FROM eclipse-temurin:21-jdk AS build

WORKDIR /workspace

COPY . .

ARG SERVICE

RUN chmod +x gradlew \
    && ./gradlew ":${SERVICE}:bootJar" --no-daemon -x test \
    && find "${SERVICE}/build/libs" -maxdepth 1 -name '*.jar' ! -name '*-plain.jar' -exec cp {} /workspace/app.jar \;

FROM eclipse-temurin:21-jre-alpine

WORKDIR /app

COPY --from=build /workspace/app.jar /app/app.jar

ENTRYPOINT ["java", "-jar", "/app/app.jar"]
