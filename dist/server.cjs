var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// server.ts
var import_express = __toESM(require("express"));
var import_cors = __toESM(require("cors"));
var import_cookie_parser = __toESM(require("cookie-parser"));
var import_path = __toESM(require("path"));
var import_vite = require("vite");
var import_client = require("@prisma/client");
var import_bcryptjs = __toESM(require("bcryptjs"));
var import_jsonwebtoken = __toESM(require("jsonwebtoken"));
var prisma = new import_client.PrismaClient();
var JWT_SECRET = process.env.JWT_SECRET || "rapidpieces-super-secret-key-change-me";
async function startServer() {
  const app = (0, import_express.default)();
  const PORT = 3e3;
  app.use((0, import_cors.default)());
  app.use(import_express.default.json());
  app.use((0, import_cookie_parser.default)());
  const apiRouter = import_express.default.Router();
  apiRouter.post("/auth/register", async (req, res) => {
    try {
      const { email, password, name, phone, role } = req.body;
      const existingUser = await prisma.user.findFirst({
        where: { OR: [{ email }, { phone }] }
      });
      if (existingUser) {
        return res.status(400).json({ error: "Email ou t\xE9l\xE9phone d\xE9j\xE0 utilis\xE9" });
      }
      const hashedPassword = await import_bcryptjs.default.hash(password, 10);
      const user = await prisma.user.create({
        data: {
          email,
          phone,
          password: hashedPassword,
          name,
          role: role || "BUYER",
          kycStatus: role === "VENDOR" ? "PENDING" : "APPROVED"
        }
      });
      if (role === "VENDOR") {
        await prisma.vendor.create({
          data: {
            userId: user.id,
            shopName: name || "Ma Boutique"
          }
        });
      }
      const token = import_jsonwebtoken.default.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: "7d" });
      res.cookie("auth_token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        maxAge: 7 * 24 * 60 * 60 * 1e3
        // 7 days
      });
      res.status(201).json({ user: { id: user.id, email: user.email, name: user.name, role: user.role, kycStatus: user.kycStatus }, token });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Erreur lors de l'inscription" });
    }
  });
  apiRouter.post("/auth/login", async (req, res) => {
    try {
      const { email, password } = req.body;
      const user = await prisma.user.findUnique({ where: { email } });
      if (!user) {
        return res.status(401).json({ error: "Identifiants invalides" });
      }
      const isValid = await import_bcryptjs.default.compare(password, user.password);
      if (!isValid) {
        return res.status(401).json({ error: "Identifiants invalides" });
      }
      const token = import_jsonwebtoken.default.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: "7d" });
      res.cookie("auth_token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        maxAge: 7 * 24 * 60 * 60 * 1e3
      });
      res.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role, kycStatus: user.kycStatus }, token });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Erreur lors de la connexion" });
    }
  });
  apiRouter.get("/auth/me", async (req, res) => {
    const token = req.cookies.auth_token;
    if (!token) return res.status(401).json({ error: "Non authentifi\xE9" });
    try {
      const decoded = import_jsonwebtoken.default.verify(token, JWT_SECRET);
      const user = await prisma.user.findUnique({
        where: { id: decoded.id },
        select: { id: true, email: true, name: true, role: true, phone: true, kycStatus: true }
      });
      if (!user) return res.status(404).json({ error: "Utilisateur non trouv\xE9" });
      res.json({ user });
    } catch (err) {
      res.status(401).json({ error: "Token invalide" });
    }
  });
  apiRouter.post("/auth/logout", (req, res) => {
    res.clearCookie("auth_token");
    res.json({ success: true });
  });
  const requireAuth = (req, res, next) => {
    const token = req.cookies.auth_token;
    if (!token) return res.status(401).json({ error: "Non authentifi\xE9" });
    try {
      req.user = import_jsonwebtoken.default.verify(token, JWT_SECRET);
      next();
    } catch (err) {
      res.status(401).json({ error: "Token invalide" });
    }
  };
  apiRouter.get("/products", async (req, res) => {
    const { q, category } = req.query;
    const where = {};
    if (q) {
      where.OR = [
        { title: { contains: String(q) } },
        { oemRef: { contains: String(q) } },
        { brand: { contains: String(q) } }
      ];
    }
    if (category) where.category = String(category);
    try {
      const products = await prisma.product.findMany({
        where,
        include: { vendor: { select: { shopName: true } } },
        orderBy: { createdAt: "desc" }
      });
      res.json({ products });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: "Erreur Serveur" });
    }
  });
  apiRouter.get("/products/:id", async (req, res) => {
    try {
      const product = await prisma.product.findUnique({
        where: { id: req.params.id },
        include: { vendor: { select: { shopName: true } } }
      });
      if (!product) return res.status(404).json({ error: "Produit non trouv\xE9" });
      res.json({ product });
    } catch (e) {
      res.status(500).json({ error: "Erreur Serveur" });
    }
  });
  apiRouter.post("/products", requireAuth, async (req, res) => {
    if (req.user.role !== "VENDOR" && req.user.role !== "ADMIN") {
      return res.status(403).json({ error: "Acc\xE8s refus\xE9" });
    }
    try {
      const vendor = await prisma.vendor.findUnique({ where: { userId: req.user.id } });
      if (!vendor) return res.status(404).json({ error: "Vendeur non trouv\xE9" });
      const { title, oemRef, category, brand, model, year, price, stock, state, images } = req.body;
      const product = await prisma.product.create({
        data: {
          vendorId: vendor.id,
          title,
          oemRef,
          category,
          brand,
          model,
          year: year ? parseInt(year) : null,
          price: parseFloat(price),
          stock: parseInt(stock),
          state,
          images: JSON.stringify(images || [])
        }
      });
      res.status(201).json({ product });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: "Erreur Serveur" });
    }
  });
  apiRouter.post("/orders", requireAuth, async (req, res) => {
    try {
      const { items } = req.body;
      const total = items.reduce((acc, item) => acc + item.quantity * item.unitPrice, 0);
      const order = await prisma.order.create({
        data: {
          buyerId: req.user.id,
          total,
          status: "CONFIRMED",
          items: {
            create: items.map((item) => ({
              productId: item.productId,
              quantity: parseInt(item.quantity),
              unitPrice: parseFloat(item.unitPrice)
            }))
          }
        },
        include: { items: true }
      });
      res.status(201).json({ order });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: "Erreur Serveur" });
    }
  });
  apiRouter.get("/orders", requireAuth, async (req, res) => {
    try {
      if (req.user.role === "VENDOR") {
        const vendor = await prisma.vendor.findUnique({ where: { userId: req.user.id } });
        if (!vendor) return res.status(404).json({ error: "Vendeur non trouv\xE9" });
        const orders = await prisma.order.findMany({
          where: {
            items: {
              some: {
                product: {
                  vendorId: vendor.id
                }
              }
            }
          },
          include: {
            items: {
              include: {
                product: true
              }
            },
            buyer: {
              select: {
                name: true,
                email: true,
                phone: true
              }
            }
          },
          orderBy: { createdAt: "desc" }
        });
        res.json({ orders });
      } else if (req.user.role === "ADMIN") {
        const orders = await prisma.order.findMany({
          include: {
            items: {
              include: {
                product: true
              }
            },
            buyer: {
              select: {
                name: true,
                email: true,
                phone: true
              }
            }
          },
          orderBy: { createdAt: "desc" }
        });
        res.json({ orders });
      } else {
        const orders = await prisma.order.findMany({
          where: { buyerId: req.user.id },
          include: {
            items: {
              include: {
                product: true
              }
            }
          },
          orderBy: { createdAt: "desc" }
        });
        res.json({ orders });
      }
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: "Erreur Serveur" });
    }
  });
  apiRouter.get("/orders/:id", requireAuth, async (req, res) => {
    try {
      const order = await prisma.order.findUnique({
        where: { id: req.params.id },
        include: { items: { include: { product: true } } }
      });
      if (!order) return res.status(404).json({ error: "Commande introuvable" });
      if (order.buyerId !== req.user.id && req.user.role !== "ADMIN" && req.user.role !== "VENDOR") {
        return res.status(403).json({ error: "Acc\xE8s refus\xE9" });
      }
      res.json({ order });
    } catch (e) {
      res.status(500).json({ error: "Erreur Serveur" });
    }
  });
  apiRouter.patch("/orders/:id/status", requireAuth, async (req, res) => {
    try {
      const { status } = req.body;
      const order = await prisma.order.update({
        where: { id: req.params.id },
        data: { status }
      });
      res.json({ order });
    } catch (e) {
      res.status(500).json({ error: "Erreur Serveur" });
    }
  });
  apiRouter.post("/requests", requireAuth, async (req, res) => {
    try {
      const { fullName, phone, vehicle, partName, chassis, description, imageUrl } = req.body;
      const request = await prisma.partRequest.create({
        data: {
          buyerId: req.user.id,
          fullName,
          phone,
          vehicle,
          partName,
          chassis,
          description,
          imageUrl
        }
      });
      res.status(201).json({ request });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: "Erreur Serveur" });
    }
  });
  apiRouter.get("/requests", requireAuth, async (req, res) => {
    try {
      const requests = await prisma.partRequest.findMany({
        where: req.user.role === "ADMIN" ? {} : { buyerId: req.user.id },
        orderBy: { createdAt: "desc" }
      });
      res.json({ requests });
    } catch (e) {
      res.status(500).json({ error: "Erreur Serveur" });
    }
  });
  apiRouter.patch("/requests/:id/status", requireAuth, async (req, res) => {
    try {
      if (req.user.role !== "ADMIN") return res.status(403).json({ error: "Acc\xE8s refus\xE9" });
      const { status } = req.body;
      const request = await prisma.partRequest.update({
        where: { id: req.params.id },
        data: { status }
      });
      res.json({ request });
    } catch (e) {
      res.status(500).json({ error: "Erreur Serveur" });
    }
  });
  apiRouter.post("/disputes", requireAuth, async (req, res) => {
    try {
      const { orderId, reason, description } = req.body;
      const dispute = await prisma.dispute.create({
        data: {
          orderId,
          reason,
          description
        }
      });
      await prisma.order.update({
        where: { id: orderId },
        data: { status: "LITIGE" }
      });
      res.status(201).json({ dispute });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: "Erreur Serveur" });
    }
  });
  apiRouter.post("/payments/initiate", requireAuth, async (req, res) => {
    try {
      const { orderId, method } = req.body;
      res.json({
        success: true,
        message: `Paiement s\xE9curis\xE9 via ${method} initi\xE9 avec succ\xE8s.`
      });
    } catch (e) {
      res.status(500).json({ error: "Erreur Serveur" });
    }
  });
  app.use("/api", apiRouter);
  if (process.env.NODE_ENV !== "production") {
    const vite = await (0, import_vite.createServer)({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = import_path.default.join(process.cwd(), "dist");
    app.use(import_express.default.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(import_path.default.join(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Serveur d\xE9marr\xE9 sur le port ${PORT}`);
  });
}
startServer();
//# sourceMappingURL=server.cjs.map
