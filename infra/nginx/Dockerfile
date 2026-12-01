# Stage 1: Build PWA React 19 + TypeScript + Vite
FROM node:24-alpine AS frontend_builder
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: Nginx final non-privilégié servant le build PWA
FROM nginx:1.27-alpine
COPY infra/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=frontend_builder /app/frontend/dist /usr/share/nginx/html
EXPOSE 8080
