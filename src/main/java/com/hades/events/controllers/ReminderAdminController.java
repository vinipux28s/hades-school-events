package com.hades.events.controllers;

import com.hades.events.models.AppUser;
import com.hades.events.services.ReminderService;
import jakarta.servlet.http.HttpSession;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

/** Manual trigger of the reminder job for admins (task 10). */
@Controller
public class ReminderAdminController {
    private final ReminderService reminderService;
    private final CurrentUser currentUser;

    public ReminderAdminController(ReminderService reminderService, CurrentUser currentUser) {
        this.reminderService = reminderService;
        this.currentUser = currentUser;
    }

    @PostMapping("/admin/reminders/run")
    public String run(HttpSession session, RedirectAttributes redirect) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        boolean admin = user.getRole().name().equals("ADMIN") || user.getRole().name().equals("SUPER_ADMIN");
        if (!admin) {
            redirect.addFlashAttribute("error", "Only administrators can run reminders.");
            return "redirect:/";
        }
        int sent = reminderService.sendDueReminders("manual:" + user.getId());
        redirect.addFlashAttribute("message", "Reminder run finished; sent " + sent + ".");
        return "redirect:/";
    }
}
