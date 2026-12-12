async (page) => {
  const context = page.context()
  const alice = await context.newPage()
  const bob = await context.newPage()
  const errors = []
  try {
    for (const tab of [alice, bob]) {
      await tab.setViewportSize({ width: 1280, height: 800 })
      tab.on('pageerror', error => errors.push(error.message))
    }
    const suffix = String(Date.now())
    const aliceName = `qa_a${suffix}`
    const bobName = `qa_b${suffix}`
    async function register(username) {
      const response = await fetch('http://127.0.0.1:19482/users/register', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, fullName: username, email: `${username}@example.test`, password: 'testpass123' }),
      })
      if (!response.ok) throw new Error(`Registration failed: ${response.status}`)
      return response.json()
    }
    const a = await register(aliceName)
    const b = await register(bobName)
    for (const [tab, account, origin] of [[alice, a, 'http://127.0.0.1:19483'], [bob, b, 'http://localhost:19483']]) {
      await tab.addInitScript(({ user, token }) => {
        localStorage.setItem('persist:user', JSON.stringify({ user: JSON.stringify(user), token: JSON.stringify(token), _persist: JSON.stringify({ version: -1, rehydrated: true }) }))
      }, account)
      await tab.goto(`${origin}/chat`)
      await tab.getByText('Ulangan', { exact: true }).waitFor({ timeout: 15000 })
    }
    await alice.getByRole('button', { name: 'Yangi suhbat' }).click()
    await alice.getByRole('dialog', { name: 'Yangi suhbat' }).getByRole('button', { name: new RegExp(bobName) }).click()
    await bob.getByRole('button', { name: 'Yangi suhbat' }).click()
    await bob.getByRole('dialog', { name: 'Yangi suhbat' }).getByRole('button', { name: new RegExp(aliceName) }).click()
    await alice.getByLabel('Xabar matni').fill('Salom real vaqt')
    await alice.getByRole('button', { name: 'Yuborish' }).click()
    await bob.locator('.chat-bubble').getByText('Salom real vaqt', { exact: true }).waitFor({ timeout: 10000 })
    await bob.getByLabel('Xabar matni').fill('Javob keldi')
    await bob.getByRole('button', { name: 'Yuborish' }).click()
    await alice.locator('.chat-bubble').getByText('Javob keldi', { exact: true }).waitFor({ timeout: 10000 })
    await bob.goto('http://localhost:19483/notifications')
    await bob.getByText(`@${aliceName}`).first().waitFor()
    await bob.getByText('sizga xabar yubordi').first().waitFor()
    await bob.waitForTimeout(500)
    const firstNotice = bob.locator('li').filter({ hasText: `@${aliceName}` }).first().getByRole('link')
    const unread = await firstNotice.getAttribute('class')
    if (!unread.includes('bg-primary/10')) throw new Error('New notification lost its unread highlight on opening')
    const notices = await (await fetch('http://127.0.0.1:19482/notifications', { headers: { Authorization: `Bearer ${b.token}` } })).json()
    const firstMessageId = notices.notifications.find(item => item.type === 'message' && item.from?._id === a.user._id)?.targetId
    if (!firstMessageId) throw new Error('Message notification has no target')
    await firstNotice.click()
    await bob.locator(`[data-message-id="${firstMessageId}"]`).waitFor({ timeout: 10000 })
    await bob.goto('http://localhost:19483/notifications')
    await alice.getByLabel('Xabar matni').fill('Bildirishnoma jonli')
    await alice.getByRole('button', { name: 'Yuborish' }).click()
    await bob.waitForFunction(name => [...document.querySelectorAll('li')].filter(item => item.textContent.includes(`@${name}`) && item.textContent.includes('sizga xabar yubordi')).length >= 2, aliceName, { timeout: 10000 })
    let allRead = false
    for (let i = 0; i < 40 && !allRead; i++) {
      const response = await fetch('http://127.0.0.1:19482/notifications', { headers: { Authorization: `Bearer ${b.token}` } })
      const data = await response.json()
      allRead = data.notifications.length >= 2 && data.notifications.every(item => item.read)
      if (!allRead) await bob.waitForTimeout(50)
    }
    if (!allRead) throw new Error('Open notifications were not marked read')
    await bob.goto('http://localhost:19483/chat')
    await bob.getByRole('button', { name: new RegExp(aliceName) }).first().click()
    await bob.locator('.chat-bubble').getByText('Salom real vaqt', { exact: true }).waitFor()
    await bob.getByText('Ulangan', { exact: true }).waitFor()
    await context.setOffline(true)
    await bob.getByText('Ulanmoqda…', { exact: true }).waitFor({ timeout: 10000 })
    const offlineMessage = await fetch(`http://127.0.0.1:19482/messages/${b.user._id}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${a.token}` }, body: JSON.stringify({ text: 'Ulanish tiklanganda' }) })
    if (offlineMessage.status !== 201) throw new Error(`Offline fixture request failed: ${offlineMessage.status}`)
    await context.setOffline(false)
    await bob.getByText('Ulangan', { exact: true }).waitFor({ timeout: 20000 })
    await bob.locator('.chat-bubble').getByText('Ulanish tiklanganda', { exact: true }).waitFor({ timeout: 10000 })
    let releaseOld, reportCaptured
    const captured = new Promise(resolve => { reportCaptured = resolve })
    const hold = new Promise(resolve => { releaseOld = resolve })
    let first = true
    const historyUrl = `**/messages/${a.user._id}`
    await bob.route(historyUrl, async route => {
      if (route.request().method() !== 'GET' || !first) return route.continue()
      first = false
      const oldResponse = await route.fetch()
      reportCaptured()
      await hold
      await route.fulfill({ response: oldResponse })
    })
    await bob.goto('http://localhost:19483/chat')
    await bob.getByText('Ulangan', { exact: true }).waitFor()
    await bob.getByRole('button', { name: new RegExp(aliceName) }).first().click()
    await captured
    const raceMessage = await fetch(`http://127.0.0.1:19482/messages/${b.user._id}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${a.token}` }, body: JSON.stringify({ text: 'Yangi xabar tartibi' }) })
    if (raceMessage.status !== 201) throw new Error('Race test message failed')
    await bob.waitForTimeout(1000)
    releaseOld()
    await bob.waitForTimeout(500)
    if (await bob.locator('.chat-bubble').getByText('Yangi xabar tartibi', { exact: true }).count() !== 1) throw new Error('Older history response hid the newest message')
    await bob.unroute(historyUrl)
    await bob.setViewportSize({ width: 390, height: 844 })
    await bob.getByLabel('Xabar matni').fill('Mobil xabar')
    await bob.getByRole('button', { name: 'Yuborish' }).click({ timeout: 10000 })
    await alice.locator('.chat-bubble').getByText('Mobil xabar', { exact: true }).waitFor({ timeout: 10000 })
    await bob.getByRole('button', { name: "Suhbatlar ro'yxatiga qaytish" }).click()
    await bob.getByRole('button', { name: `${aliceName} suhbat amallari` }).click()
    await bob.getByRole('button', { name: 'Ovozni o‘chirish' }).click()
    const muted = await bob.evaluate(userId => JSON.parse(localStorage.getItem(`chat_muted_${userId}`) || '[]'), b.user._id)
    if (!muted.includes(a.user._id)) throw new Error('Muted chat was not stored for this account')
    await bob.getByRole('button', { name: `${aliceName} suhbat amallari` }).click()
    await bob.getByRole('button', { name: 'Ovozni yoqish' }).click()
    await bob.getByRole('button', { name: `${aliceName} suhbat amallari` }).click()
    await bob.getByRole('button', { name: 'Suhbatni o‘chirish' }).click()
    await bob.getByRole('dialog', { name: 'Suhbatni o‘chirish' }).getByRole('button', { name: 'Bekor qilish' }).click()
    await bob.getByRole('button', { name: `${aliceName} suhbat amallari` }).click()
    await bob.getByRole('button', { name: 'Suhbatni o‘chirish' }).click()
    await bob.getByRole('dialog', { name: 'Suhbatni o‘chirish' }).getByRole('button', { name: 'O‘chirish' }).click()
    await bob.getByRole('button', { name: `${aliceName} suhbat amallari` }).waitFor({ state: 'hidden', timeout: 10000 })
    const bobHistory = await (await fetch(`http://127.0.0.1:19482/messages/${a.user._id}`, { headers: { Authorization: `Bearer ${b.token}` } })).json()
    const aliceHistory = await (await fetch(`http://127.0.0.1:19482/messages/${b.user._id}`, { headers: { Authorization: `Bearer ${a.token}` } })).json()
    if (bobHistory.messages.length !== 0 || aliceHistory.messages.length === 0) throw new Error('Conversation deletion affected the wrong account')
    if (errors.length) throw new Error(`Browser errors: ${errors.join('; ')}`)
    return { twoWay: 'PASS', notification: 'PASS', notificationTarget: 'PASS', reloadHistory: 'PASS', reconnect: 'PASS', responseOrder: 'PASS', mobile: 'PASS', mobileMenu: 'PASS', deletionIsolation: 'PASS', browserErrors: errors.length }
  } finally {
    await context.setOffline(false)
    for (const tab of [alice, bob]) {
      try { await tab.evaluate(() => localStorage.removeItem('persist:user')) } catch {}
      await tab.close()
    }
  }
}
