FROM node:18-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY public ./public
COPY src ./src

# Served under /crypt-monitor/ (matches "homepage" in package.json)
ARG PUBLIC_URL=/crypt-monitor
ENV PUBLIC_URL=$PUBLIC_URL
RUN npm run build


FROM nginx:alpine
COPY --from=builder /app/build /usr/share/nginx/html/crypt-monitor
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:3000/health || exit 1
CMD ["nginx", "-g", "daemon off;"]
