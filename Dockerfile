# 风电智慧养护系统 · 一体化镜像（前端构建 + 鉴权服务器），固定 linux/amd64
# 构建：docker buildx build --platform linux/amd64 -t wind-cockpit:1.0-amd64 --load .
# Docker Hub 不通时：追加 --build-arg BASE=docker.m.daocloud.io/library/node:20-alpine

# 基础镜像可通过 --build-arg BASE=... 覆盖（用于镜像加速站）
ARG BASE=node:20-alpine

# ---------- 阶段 1：前端构建 ----------
FROM --platform=linux/amd64 ${BASE} AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# ---------- 阶段 2：运行时（零依赖，无需 node_modules） ----------
FROM --platform=linux/amd64 ${BASE}
ENV NODE_ENV=production \
    PORT=8080
WORKDIR /app

# 非 root 运行
RUN addgroup -S app && adduser -S app -G app

COPY --from=build /app/dist ./dist
COPY server ./server

USER app
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD wget -qO- http://127.0.0.1:8080/api/health || exit 1

CMD ["node", "server/index.js"]
