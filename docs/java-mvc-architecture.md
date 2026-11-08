# Диаграма на архитектурата - Java версия

Java версията е Spring Boot MVC приложение с многослойна архитектура. Кодът е групиран по технически слоеве: контролери, услуги, хранилища и модели.

## Архитектурна диаграма

```mermaid
flowchart TB
    user[Потребител през браузър]

    subgraph UI["UI слой"]
        templates["Thymeleaf templates<br/>src/main/resources/templates"]
        static["CSS стилове<br/>src/main/resources/static"]
    end

    subgraph MVC["Controller слой"]
        home["HomeController"]
        auth["AuthController"]
        users["UserController"]
        events["EventController"]
        registrations["RegistrationController"]
        reports["ReportController"]
        api["ApiController"]
        current["CurrentUser"]
    end

    subgraph Business["Бизнес логика"]
        userService["UserService<br/>потребители, роли, soft delete"]
        eventService["EventService<br/>събития и статуси"]
        registrationService["RegistrationService<br/>регистрации и waitlist"]
        notificationService["NotificationService<br/>системни съобщения"]
        reportService["ReportService / PdfReportService<br/>отчети и PDF export"]
        passwordService["PasswordService<br/>хеширане на пароли"]
    end

    subgraph DataAccess["Достъп до данни"]
        userRepo["UserRepository"]
        eventRepo["EventRepository"]
        registrationRepo["RegistrationRepository"]
        notificationRepo["NotificationRepository"]
    end

    subgraph Domain["Domain модели"]
        models["AppUser, UserRole, SchoolEvent,<br/>Registration, NotificationMessage,<br/>EventForm и enum статуси"]
    end

    subgraph Database["База данни"]
        h2["H2 file database<br/>schema.sql"]
    end

    user --> templates
    templates --> home
    templates --> auth
    templates --> users
    templates --> events
    templates --> registrations
    templates --> reports
    static --> templates

    home --> userService
    home --> eventService
    home --> registrationService
    home --> notificationService
    auth --> userService
    users --> userService
    events --> eventService
    registrations --> registrationService
    reports --> reportService
    api --> userService
    api --> eventService
    api --> registrationService
    api --> notificationService
    current --> userService

    userService --> userRepo
    userService --> passwordService
    eventService --> eventRepo
    eventService --> registrationRepo
    eventService --> notificationService
    registrationService --> registrationRepo
    registrationService --> eventRepo
    registrationService --> userService
    registrationService --> notificationService
    notificationService --> notificationRepo
    reportService --> eventService
    reportService --> registrationRepo

    userRepo --> models
    eventRepo --> models
    registrationRepo --> models
    notificationRepo --> models

    userRepo --> h2
    eventRepo --> h2
    registrationRepo --> h2
    notificationRepo --> h2
```

## Слоеве

| Слой | Папка | Предназначение |
|------|-------|----------------|
| UI | `src/main/resources/templates` | Thymeleaf HTML страници за login, регистрация, събития, отчети и управление на потребители. |
| Static assets | `src/main/resources/static` | CSS стилове за MVC интерфейса. |
| Controllers | `src/main/java/com/hades/events/controllers` | Приемат HTTP заявки, проверяват текущия потребител и подават данни към view-тата или API отговорите. |
| Services | `src/main/java/com/hades/events/services` | Съдържат бизнес правилата: роли, събития, регистрации, waitlist, известия, отчети, PDF export и пароли. |
| Repositories | `src/main/java/com/hades/events/repositories` | Изолират достъпа до базата чрез `JdbcTemplate`. |
| Models | `src/main/java/com/hades/events/models` | Домейн обекти и enum-и, използвани от услугите, контролерите и хранилищата. |
| Config | `src/main/java/com/hades/events/config` | Начално зареждане на демонстрационни данни. |
| Database schema | `src/main/resources/schema.sql` | Създава и обновява таблиците при старт на приложението. |

## Архитектурен подход

Приложението следва MVC и многослойна архитектура:

1. Потребителят работи през Thymeleaf UI.
2. Controller получава заявката и извиква подходящ Service.
3. Service изпълнява бизнес правилата и използва Repository за четене/запис.
4. Repository изпълнява SQL към H2 базата.
5. Controller връща HTML view или JSON/PDF отговор.

Така UI логиката, бизнес правилата и достъпът до данни остават разделени и по-лесни за промяна.
