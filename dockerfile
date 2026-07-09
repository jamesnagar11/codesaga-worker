FROM node:18

RUN apt-get update && apt-get install -y \
    openjdk-17-jdk \       
    g++ \
    && apt-get clean      

WORKDIR /app

COPY package.json package-lock.json /app/

RUN npm install

COPY . /app/

RUN npm install -g typescript

RUN npx tsc -b

CMD ["node", "dist/index.js"]