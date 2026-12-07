# ==============================================================================
# Stage 1: "builder" — Compiles TypeScript & bundles the React + Vite frontend
# ==============================================================================
FROM node:22-alpine AS builder

WORKDIR /app

# Copy package manifests first so Docker caches `npm ci` when only source code changes
COPY package.json package-lock.json* ./
RUN npm ci

# Copy source code and build production assets into /app/dist
COPY . .
RUN npm run build

# ==============================================================================
# Stage 2: "runner" — Lightweight production image (no devDependencies!)
# ==============================================================================
FROM node:22-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

# Install ONLY production runtime dependencies (express)
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy the compiled Vite frontend from Stage 1 and the stateless SSE server
COPY --from=builder /app/dist ./dist
COPY server ./server

# Run as built-in non-root `node` user for better container security on VPS
USER node

EXPOSE 3000

# Built-in Docker healthcheck for VPS / container orchestrators
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:${PORT}/api/health || exit 1

CMD ["node", "server/index.js"]
