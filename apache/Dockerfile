FROM node:22-alpine AS frontend-build

WORKDIR /app

COPY frontend/package.json frontend/package-lock.json ./
RUN npm install

COPY frontend/ ./
RUN npm run build

FROM httpd:2.4

RUN sed -ri \
    -e 's/^#(LoadModule proxy_module )/\1/' \
    -e 's/^#(LoadModule proxy_http_module )/\1/' \
    -e 's/^#(LoadModule rewrite_module )/\1/' \
    -e 's/^#(LoadModule headers_module )/\1/' \
    -e 's/^#(LoadModule deflate_module )/\1/' \
    -e 's/^#(LoadModule filter_module )/\1/' \
    -e 's/^#(Include conf\/extra\/httpd-vhosts\.conf)/\1/' \
    /usr/local/apache2/conf/httpd.conf

RUN rm -rf /usr/local/apache2/htdocs/*

COPY apache/httpd-vhosts.conf /usr/local/apache2/conf/extra/httpd-vhosts.conf
COPY --from=frontend-build /app/dist/frontend/browser/ /usr/local/apache2/htdocs/

EXPOSE 80
