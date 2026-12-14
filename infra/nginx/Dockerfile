# syntax=docker/dockerfile:1
# Stage 1: Build PWA React 19 + TypeScript + Vite
FROM node:24-alpine AS frontend_builder
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --prefer-offline --no-audit --no-fund
COPY frontend/tsconfig.json frontend/tsconfig.app.json frontend/vite.config.ts frontend/index.html ./
COPY frontend/public ./public
COPY frontend/src ./src
ARG VITE_USE_MOCKS=false
ARG VITE_API_BASE_URL=/api/v1
ARG VITE_VAPID_PUBLIC_KEY=
ARG VITE_REVERB_APP_KEY=relais-reverb-key
ARG VITE_REVERB_HOST=
ARG VITE_REVERB_PORT=
ARG VITE_REVERB_SCHEME=
ENV VITE_USE_MOCKS=${VITE_USE_MOCKS}
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
ENV VITE_VAPID_PUBLIC_KEY=${VITE_VAPID_PUBLIC_KEY}
ENV VITE_REVERB_APP_KEY=${VITE_REVERB_APP_KEY}
ENV VITE_REVERB_HOST=${VITE_REVERB_HOST}
ENV VITE_REVERB_PORT=${VITE_REVERB_PORT}
ENV VITE_REVERB_SCHEME=${VITE_REVERB_SCHEME}
ENV NODE_OPTIONS=--max-old-space-size=1536
RUN npm run build

# Stage 2: Nginx final non-privilégié servant le build PWA
FROM nginx:1.27-alpine
COPY infra/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=frontend_builder /app/frontend/dist /usr/share/nginx/html
EXPOSE 8080
