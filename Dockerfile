FROM node:24-alpine AS dependencies

WORKDIR /app

RUN apk add --no-cache openssl

COPY package.json package-lock.json ./
RUN npm ci

FROM dependencies AS migrator

WORKDIR /app

COPY package.json prisma.config.ts ./
COPY prisma ./prisma

CMD ["npm", "run", "db:migrate"]

FROM dependencies AS builder

WORKDIR /app

ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

ENV DATABASE_URL="postgresql://postgres:local@db:5432/postgres?schema=public"
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL
ENV NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
ENV NEXT_TELEMETRY_DISABLED=1

COPY . .

RUN npm run db:generate
RUN npm run build
RUN mkdir -p public

FROM node:24-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
ENV NEXT_TELEMETRY_DISABLED=1

RUN mkdir -p .next && chown node:node .next

COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static

USER node

EXPOSE 3000

CMD ["node", "server.js"]

FROM node:24-alpine AS alert-worker
WORKDIR /app
COPY scripts/calibration-alert-worker.mjs ./
USER node
CMD ["node", "calibration-alert-worker.mjs"]
