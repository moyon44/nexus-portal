# ---- Dépendances ----
FROM node:20-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ---- Développement : code monté depuis l'hôte, rechargement à chaud (./front.sh dev) ----
FROM deps AS dev
COPY . .
EXPOSE 3000
CMD ["npm", "run", "dev"]

# ---- Compilation ----
FROM deps AS build
COPY . .
RUN npm run build

# ---- Production : fichiers compilés, servis par nginx ----
FROM nginx:alpine AS prod
COPY nginx.front.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD wget -qO /dev/null http://127.0.0.1:3000/ || exit 1
