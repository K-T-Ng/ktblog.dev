FROM eclipse-temurin:25-jdk AS build
WORKDIR /workspace
COPY apps/api/.mvn .mvn
COPY apps/api/mvnw apps/api/pom.xml ./
RUN ./mvnw --batch-mode dependency:go-offline
COPY apps/api/src src
RUN ./mvnw --batch-mode -DskipTests -Dktlint.skip=true package

FROM eclipse-temurin:25-jre
RUN useradd --system --uid 10001 --no-create-home app
WORKDIR /app
COPY --from=build /workspace/target/*.jar app.jar
USER 10001
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
