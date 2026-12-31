FROM node:24-alpine AS builder
WORKDIR /srv
COPY frontend/package*.json ./
RUN npm ci
COPY frontend .
RUN npm run build
FROM nginx:alpine
COPY infrastructure/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /srv/dist /usr/share/nginx/html
