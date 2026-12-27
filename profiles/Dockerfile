FROM node:24.12.0-bookworm-slim@sha256:7326fb2dbdce998edd72140946851be64ef4a643e8715e138ca467e8e9d92c99 AS base
WORKDIR /opt/app
ARG STARTER=starter
COPY ${STARTER}/package*.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund && npm cache clean --force
WORKDIR /work
RUN mkdir /work/dist && chown node /work/dist && ln -s /opt/app/node_modules /work/node_modules
COPY ${STARTER}/ ./
USER node

FROM base AS a
USER root
WORKDIR /opt/runner
COPY profiles/package*.json ./
RUN npm ci --no-audit --no-fund && npm cache clean --force
ENV PATH=/opt/runner/node_modules/.bin:$PATH HOME=/home/node OPENCODE_DISABLE_AUTOUPDATE=true OPENCODE_DISABLE_MODELS_FETCH=true OPENCODE_DISABLE_DEFAULT_PLUGINS=true OPENCODE_DISABLE_EXTERNAL_SKILLS=true
COPY profiles/relay.mjs /opt/relay.mjs
ARG RUN_UID=1000
RUN if [ "$RUN_UID" != 1000 ]; then usermod -u "$RUN_UID" node; fi && chown node /home/node /work/dist
WORKDIR /work
USER node

FROM a AS b
USER root
WORKDIR /opt/guide
COPY profiles/B/package*.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund && npm cache clean --force && \
  mkdir -p /home/node/.config/opencode/skills && cp -R node_modules/modern-web-guidance/skills/modern-web-guidance /home/node/.config/opencode/skills/ && \
  sed -i 's/npx -y modern-web-guidance@latest/modern-web-guidance/g' /home/node/.config/opencode/skills/modern-web-guidance/SKILL.md
ENV PATH=/opt/guide/node_modules/.bin:$PATH
WORKDIR /work
USER node
