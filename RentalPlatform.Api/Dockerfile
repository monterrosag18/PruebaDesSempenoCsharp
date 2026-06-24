FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY RentalPlatform.Api.csproj .
RUN dotnet restore RentalPlatform.Api.csproj

COPY . .
RUN dotnet publish RentalPlatform.Api.csproj -c Release -o /app/publish

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

COPY --from=build /app/publish .

EXPOSE 8080

ENTRYPOINT ["dotnet", "RentalPlatform.Api.dll"]