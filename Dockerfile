FROM node:22-bookworm-slim AS frontend
WORKDIR /frontend
COPY package.json package-lock.json ./
RUN npm ci
COPY src ./src
COPY scripts ./scripts
COPY tsconfig.json vite.config.ts ./
RUN npm run build

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS publish
WORKDIR /src
COPY MawethuGym.Web.csproj ./
RUN dotnet restore
COPY . ./
COPY --from=frontend /frontend/wwwroot/app ./wwwroot/app
COPY --from=frontend /frontend/wwwroot/models/face ./wwwroot/models/face
RUN dotnet publish MawethuGym.Web.csproj --configuration Release --no-restore --output /app/publish

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
ENV ASPNETCORE_URLS=http://0.0.0.0:10000
EXPOSE 10000
COPY --from=publish /app/publish ./
ENTRYPOINT ["dotnet", "MawethuGym.Web.dll"]
