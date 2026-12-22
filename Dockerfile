FROM node:24.22.3-slim@sha256:dc26ae92c9fb15cf6b1d63e20f0944b2efe0f115b20e00be48fb23fceb061c54 AS build
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
# Ops and Agents are distributed. The compatibility test stack explicitly selects suite. See src/editions/types.ts.
ARG EDITION=ops
RUN HIVEXUI_EDITION="$EDITION" npm run build

FROM ghcr.io/hivemagnus/wolfi-base@sha256:08fde33c72c0d405d41a7176291e445d12572ce9adc8fe494aa0be6e92f826a5
# Wolfi's maintained nginx package uses OpenSSL 4. The UI only serves static files.
RUN apk upgrade --no-cache \
 && apk add --no-cache 'glibc-2.44>=2.44-r38' 'nginx-mainline>=1.31.10-r1' nginx-mainline-mime-types wget \
    'openssl-4.0-libssl>=4.0.4-r0' 'openssl-4.0-libcrypto>=4.0.4-r0'
COPY nginx-runtime.conf /etc/nginx/nginx.conf
COPY nginx.conf /etc/nginx/conf.d/hivexui.conf
RUN chmod 0644 /etc/nginx/nginx.conf /etc/nginx/conf.d/hivexui.conf
COPY --from=build /build/dist /usr/share/nginx/html
USER 101:101
RUN nginx -e /dev/stderr -t && test -r /usr/share/nginx/html/index.html
EXPOSE 8080
ENTRYPOINT []
STOPSIGNAL SIGQUIT
HEALTHCHECK --interval=10s --timeout=3s CMD wget -q -O /dev/null http://127.0.0.1:8080/health
CMD ["nginx", "-e", "/dev/stderr", "-g", "daemon off;"]
