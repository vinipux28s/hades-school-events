using worker;
using api.Data;
using dotenv.net;
using Microsoft.EntityFrameworkCore;
using StackExchange.Redis;

DotEnv.Load(options: new DotEnvOptions(probeForEnv: true, probeLevelsToSearch: 4));

var builder = Host.CreateApplicationBuilder(args);
builder.Configuration.AddEnvironmentVariables();
builder.Services.AddDbContext<SchoolEventsDbContext>(options =>
{
    options.UseNpgsql(builder.Configuration.GetConnectionString("DefaultConnection"));
    options.ConfigureWarnings(w =>
        w.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.RelationalEventId.PendingModelChangesWarning));
});
builder.Services
    .AddOptions<BrevoOptions>()
    .Bind(builder.Configuration.GetSection(BrevoOptions.SectionName));
builder.Services
    .AddOptions<AppOptions>()
    .Bind(builder.Configuration.GetSection(AppOptions.SectionName));
builder.Services.AddHttpClient(BrevoEmailSender.HttpClientName, client =>
{
    client.BaseAddress = new Uri("https://api.brevo.com/");
    client.DefaultRequestHeaders.Accept.ParseAdd("application/json");
});
var redisConnectionString = builder.Configuration["Redis:ConnectionString"];
if (!string.IsNullOrWhiteSpace(redisConnectionString))
{
    builder.Services.AddSingleton<IConnectionMultiplexer>(_ =>
        ConnectionMultiplexer.Connect(redisConnectionString));
}
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<IEmailSender, BrevoEmailSender>();
builder.Services.AddHostedService<Worker>();

var host = builder.Build();
host.Run();
