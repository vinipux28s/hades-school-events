using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using api.Data;
using api.Data.Seeding;
using api.Data.Entities;
using api.Options;
using api.Services;
using api.Services.Attendance;
using api.Services.Auth;
using api.Services.EventImages;
using api.Services.Notifications;
using dotenv.net;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Hybrid;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using StackExchange.Redis;

DotEnv.Load(options: new DotEnvOptions(probeForEnv: true, probeLevelsToSearch: 4));

var builder = WebApplication.CreateBuilder(args);
builder.Configuration.AddEnvironmentVariables();

// Add services to the container.
builder.Services.AddControllers();
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor
                             | ForwardedHeaders.XForwardedProto
                             | ForwardedHeaders.XForwardedHost;

    options.KnownNetworks.Clear();
    options.KnownProxies.Clear();
});
builder.Services.AddDbContext<SchoolEventsDbContext>(options =>
{
    options.UseNpgsql(
        builder.Configuration.GetConnectionString("DefaultConnection"),
        npgsql => npgsql.MigrationsAssembly(typeof(Program).Assembly.GetName().Name));
    options.ConfigureWarnings(w =>
        w.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.RelationalEventId.PendingModelChangesWarning));
});
var redisConnectionString = builder.Configuration["Redis:ConnectionString"];
builder.Services.AddSingleton<IConnectionMultiplexer>(_ =>
{
    if (string.IsNullOrWhiteSpace(redisConnectionString))
    {
        throw new InvalidOperationException("Redis:ConnectionString must be configured for realtime notifications.");
    }

    return ConnectionMultiplexer.Connect(redisConnectionString);
});

if (string.IsNullOrWhiteSpace(redisConnectionString))
{
    builder.Services.AddDistributedMemoryCache();
}
else
{
    builder.Services.AddStackExchangeRedisCache(options =>
    {
        options.Configuration = redisConnectionString;
        options.InstanceName = "school-events:";
    });
}

builder.Services.AddHybridCache(options =>
{
    options.DefaultEntryOptions = new HybridCacheEntryOptions
    {
        Expiration = TimeSpan.FromMinutes(5),
        LocalCacheExpiration = TimeSpan.FromMinutes(1)
    };
});
builder.Services
    .AddOptions<JwtOptions>()
    .Bind(builder.Configuration.GetSection(JwtOptions.SectionName))
    .ValidateDataAnnotations()
    .ValidateOnStart();
builder.Services
    .AddOptions<ExternalAuthOptions>()
    .Bind(builder.Configuration.GetSection(ExternalAuthOptions.SectionName))
    .Validate(ExternalAuthOptionsValidation.IsValid, ExternalAuthOptionsValidation.Message)
    .ValidateOnStart();
builder.Services
    .AddOptions<SmtpOptions>()
    .Bind(builder.Configuration.GetSection(SmtpOptions.SectionName));
builder.Services
    .AddOptions<SuperAdminSeedOptions>()
    .Bind(builder.Configuration.GetSection(SuperAdminSeedOptions.SectionName))
    .ValidateDataAnnotations()
    .ValidateOnStart();
builder.Services
    .AddOptions<CloudinaryOptions>()
    .Bind(builder.Configuration.GetSection(CloudinaryOptions.SectionName));
builder.Services
    .AddOptions<AttendanceTokenOptions>()
    .Bind(builder.Configuration.GetSection(AttendanceTokenOptions.SectionName))
    .ValidateDataAnnotations()
    .ValidateOnStart();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddScoped<IPasswordHasher<User>, PasswordHasher<User>>();
builder.Services.AddSingleton<IAttendanceTokenService, AttendanceTokenService>();
builder.Services.AddScoped<ITokenService, JwtTokenService>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<AdminMaintenanceService>();
builder.Services.AddScoped<INotificationOutbox, NotificationOutbox>();
builder.Services.AddSingleton<IUserRealtimePublisher, RedisUserRealtimePublisher>();
builder.Services.AddSingleton<IEventImageStorage, CloudinaryEventImageStorage>();
builder.Services.AddSingleton<IUserRoleCache, UserRoleCache>();
builder.Services.AddScoped<SuperAdminSeedInitializer>();
builder.Services.AddHttpClient(AuthHttpClientNames.Google);
builder.Services.AddHttpClient(AuthHttpClientNames.GitHub, client =>
{
    client.DefaultRequestHeaders.UserAgent.ParseAdd("hades");
    client.DefaultRequestHeaders.Accept.ParseAdd("application/json");
});
builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer();
builder.Services.AddSingleton<IConfigureOptions<JwtBearerOptions>, ConfigureJwtBearerOptions>();
builder.Services.AddAuthorization();
builder.Services.AddCors(options =>
{
    var configuredOrigins = builder.Configuration["Authentication:CorsOrigins"]?
        .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
        .ToHashSet(StringComparer.OrdinalIgnoreCase)
        ?? new HashSet<string>(StringComparer.OrdinalIgnoreCase);

    configuredOrigins.Add("https://hades-aibest-2026.vercel.app");
    configuredOrigins.Add("http://localhost:3000");
    configuredOrigins.Add("http://127.0.0.1:3000");
    configuredOrigins.Add("https://tauri.localhost");
    configuredOrigins.Add("http://tauri.localhost");

    options.AddPolicy("AllowAll", policy =>
    {
        policy
            .SetIsOriginAllowed(origin =>
            {
                if (string.IsNullOrWhiteSpace(origin))
                {
                    return false;
                }

                if (configuredOrigins.Contains(origin))
                {
                    return true;
                }

                if (origin.StartsWith("tauri://", StringComparison.OrdinalIgnoreCase))
                {
                    return true;
                }

                return Uri.TryCreate(origin, UriKind.Absolute, out var uri)
                    && uri.Host.EndsWith("tauri.localhost", StringComparison.OrdinalIgnoreCase);
            })
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials();
    });
});
// Generate the OpenAPI document used by Swagger UI.
builder.Services.AddOpenApi();

var app = builder.Build();
app.UseForwardedHeaders();

await using (var scope = app.Services.CreateAsyncScope())
{
    var dbContext = scope.ServiceProvider.GetRequiredService<SchoolEventsDbContext>();
    await dbContext.Database.MigrateAsync();
    var superAdminSeedInitializer = scope.ServiceProvider.GetRequiredService<SuperAdminSeedInitializer>();
    await superAdminSeedInitializer.InitializeAsync();
}

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.UseSwaggerUI(options =>
    {
        options.SwaggerEndpoint("/openapi/v1.json", "v1");
        options.RoutePrefix = "swagger";
    });
}

//if (!app.Environment.IsDevelopment())
//{
//    app.UseHttpsRedirection();
//}

app.UseCors("AllowAll");
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.Run();

internal sealed class ConfigureJwtBearerOptions(IOptions<JwtOptions> jwtOptions) : IConfigureNamedOptions<JwtBearerOptions>
{
    private readonly JwtOptions _jwtOptions = jwtOptions.Value;

    public void Configure(string? name, JwtBearerOptions options) => Configure(options);

    public void Configure(JwtBearerOptions options)
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateIssuerSigningKey = true,
            ValidateLifetime = true,
            ValidIssuer = _jwtOptions.Issuer,
            ValidAudience = _jwtOptions.Audience,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_jwtOptions.SigningKey)),
            NameClaimType = JwtRegisteredClaimNames.Name,
            RoleClaimType = ClaimTypes.Role,
            ClockSkew = TimeSpan.FromMinutes(1)
        };
        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                var accessToken = context.Request.Query["access_token"];
                if (!string.IsNullOrWhiteSpace(accessToken)
                    && context.HttpContext.Request.Path.StartsWithSegments("/api/notifications/stream"))
                {
                    context.Token = accessToken;
                }

                return Task.CompletedTask;
            },
            OnTokenValidated = context =>
            {
                if (context.Principal?.Identity is not ClaimsIdentity identity)
                {
                    return Task.CompletedTask;
                }

                PromoteClaim(identity, "role", ClaimTypes.Role);
                PromoteClaim(identity, "roles", ClaimTypes.Role);
                PromoteClaim(identity, JwtRegisteredClaimNames.Sub, ClaimTypes.NameIdentifier);

                return Task.CompletedTask;
            }
        };
    }

    private static void PromoteClaim(ClaimsIdentity identity, string sourceType, string targetType)
    {
        if (identity.HasClaim(claim => claim.Type == targetType))
        {
            return;
        }

        foreach (var claim in identity.FindAll(sourceType))
        {
            identity.AddClaim(new Claim(targetType, claim.Value));
        }
    }
}

internal static class ExternalAuthOptionsValidation
{
    public const string Message =
        "External auth config is invalid. Google Web requires ClientId and ClientSecret together, and GitHub requires ClientId and ClientSecret together.";

    public static bool IsValid(ExternalAuthOptions options)
    {
        var googleWebConfigured = HasValue(options.Google.Web.ClientId) || HasValue(options.Google.Web.ClientSecret);
        if (googleWebConfigured &&
            (!HasValue(options.Google.Web.ClientId) || !HasValue(options.Google.Web.ClientSecret)))
        {
            return false;
        }

        var githubConfigured = HasValue(options.GitHub.ClientId) || HasValue(options.GitHub.ClientSecret);
        return !githubConfigured || (HasValue(options.GitHub.ClientId) && HasValue(options.GitHub.ClientSecret));
    }

    private static bool HasValue(string? value) => !string.IsNullOrWhiteSpace(value);
}
