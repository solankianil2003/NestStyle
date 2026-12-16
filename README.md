# NextStyle • NestStyle — E-Commerce Seller Management Hub (Phase 1)

Full-stack Seller Inventory, Packaging & Profit Management System for **NextStyle** (Brand: **NestStyle**) selling on Meesho, Flipkart, and Amazon.

## Tech Stack
- **Frontend (`/client`):** React (Vite) + Tailwind CSS + Lucide React + React Router DOM + Axios
- **Backend (`/server`):** Node.js + Express.js + Mongoose (MongoDB) + JWT + bcryptjs + cors + dotenv

## Quick Start

### 1. Backend (`/server`)
```bash
cd server
npm install
# Copy .env.example to .env and fill MONGO_URI & JWT_SECRET if needed
npm run dev
```
Runs API on `http://localhost:5000`.

### 2. Frontend (`/client`)
```bash
cd client
npm install
npm run dev
```
Runs Vite app on `http://localhost:5173` (with `/api` proxied to `http://localhost:5000`).
