package com.hades.events.services;

import java.util.Locale;
import org.springframework.stereotype.Service;

/**
 * Small, provider-neutral intelligent-systems layer for the MVC prototype.
 * The methods are deterministic today and can later be backed by an LLM/API.
 */
@Service
public class IntelligentSystemsService {
    public String analyzeRegistrationTrend(long today, long week, long month, long year) {
        if (today > 0) {
            return "Има " + today + " нови регистрации днес. Системата отчита активен текущ ден.";
        }
        if (week > 0) {
            return "Днес няма нова регистрация, но през последните 7 дни са добавени " + week + " потребители.";
        }
        if (month > 0) {
            return "Няма регистрации през последната седмица, а за последните 30 дни са добавени " + month + ".";
        }
        if (year > 0) {
            return "Няма скорошна регистрация. За последната година са добавени " + year + " потребители.";
        }
        return "Все още няма регистрации в избраните периоди.";
    }

    public String recommendRegistrationAction(long today, long week, long month, long year) {
        if (today >= 3 || week >= 10) {
            return "Препоръка: прегледайте новите профили и планирайте комуникация с тях.";
        }
        if (month == 0 && year > 0) {
            return "Препоръка: обновете поканите и каналите за привличане на нови участници.";
        }
        return "Препоръка: наблюдавайте тенденцията и поддържайте данните на профилите актуални.";
    }

    public String normalizeAssistantQuestion(String question) {
        return question == null ? "" : question.trim().toLowerCase(Locale.ROOT);
    }
}
