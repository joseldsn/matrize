# syntax=docker/dockerfile:1.7

# Node 22 e pnpm nas mesmas versões do CI, mais o OpenSSL, que o Prisma usa.
FROM node:22-bookworm-slim AS base
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@10.33.4 --activate
WORKDIR /app

# Instala também as dependências de desenvolvimento, porque o Prisma CLI aplica as migrações na subida.
FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm exec prisma generate
RUN pnpm build

FROM base AS runner
ENV NODE_ENV=production \
  NEXT_TELEMETRY_DISABLED=1 \
  PORT=3000 \
  HOSTNAME=0.0.0.0

COPY --from=builder --chown=node:node /app ./
USER node

EXPOSE 3000

# O /api/saude responde 200 quando o app atende e o banco responde a um SELECT 1.
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/saude').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"

# O migrate deploy só aplica o que falta e usa trava no banco, então pode rodar a cada subida e com
# mais de uma réplica. O exec deixa o Next receber o SIGTERM do docker stop.
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && exec ./node_modules/.bin/next start -H 0.0.0.0 -p ${PORT:-3000}"]
