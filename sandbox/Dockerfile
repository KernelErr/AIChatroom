FROM node:20-alpine

RUN apk add --no-cache python3

RUN adduser -D -s /bin/sh sandbox
USER sandbox
WORKDIR /home/sandbox
