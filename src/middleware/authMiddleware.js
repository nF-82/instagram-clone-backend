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

        req.user = decoded;

         next();
    }catch(error) {
        return res.status(401).json({
            message: "Token noto'g'ri yoki muddati tugagan"
        });
    }
}
module.exports = authMiddleware;