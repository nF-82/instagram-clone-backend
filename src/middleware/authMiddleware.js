const jwt = require("jsonwebtoken")

const authMiddleware = async (req, res, next) => {
    try{
        const authHeader = req.headers.authorization;
         if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({
                message: "Token mavjud emas"
            });
        }
        const token = authHeader.split(" ")[1];

         const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        // Older sessions used userId; controllers consistently read id.
        const id = decoded.id ?? decoded.userId;
        if (typeof id !== "string" || !/^[a-fA-F0-9]{24}$/.test(id)) {
            return res.status(401).json({
                message: "Token noto'g'ri, qayta kiring"
            });
        }
        req.user = { ...decoded, id };

         next();
    }catch(error) {
        return res.status(401).json({
            message: "Token noto'g'ri yoki muddati tugagan"
        });
    }
}
module.exports = authMiddleware;
