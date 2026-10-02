package com.hades.events;

import static org.hamcrest.Matchers.containsString;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import java.time.LocalDate;
import java.time.YearMonth;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:auth-flow;DB_CLOSE_DELAY=-1;DB_CLOSE_ON_EXIT=FALSE",
        "spring.sql.init.mode=always"
})
@AutoConfigureMockMvc
class AuthFlowTests {
    @Autowired
    private MockMvc mockMvc;

    @Test
    void registerSignsUserIn() throws Exception {
        MvcResult result = mockMvc.perform(post("/register")
                        .param("displayName", "Taylor Student")
                        .param("email", "taylor@student.local")
                        .param("password", "secret1")
                        .param("confirmPassword", "secret1"))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/"))
                .andReturn();

        mockMvc.perform(get("/").session((MockHttpSession) result.getRequest().getSession()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Taylor Student")));
    }

    @Test
    void loginRejectsBadPassword() throws Exception {
        mockMvc.perform(post("/login")
                        .param("email", "alex@student.local")
                        .param("password", "wrong-password"))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/login"));
    }

    @Test
    void orderPageRendersUsersAndRegistrationTimes() throws Exception {
        MvcResult result = mockMvc.perform(post("/login")
                        .param("email", "alex@student.local")
                        .param("password", "password"))
                .andExpect(status().is3xxRedirection())
                .andReturn();

        mockMvc.perform(get("/order").session((MockHttpSession) result.getRequest().getSession()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Alex Student")))
                .andExpect(content().string(containsString("Registration time")))
                .andExpect(content().string(org.hamcrest.Matchers.not(containsString("${user."))));
    }

    @Test
    void reportsPageRendersMonthlyEventCountsAndCollectedMoney() throws Exception {
        MvcResult result = mockMvc.perform(post("/login")
                        .param("email", "alex@student.local")
                        .param("password", "password"))
                .andExpect(status().is3xxRedirection())
                .andReturn();

        String eventMonth = YearMonth.from(LocalDate.now().plusDays(5)).toString();

        mockMvc.perform(get("/reports")
                        .param("month", eventMonth)
                        .param("months", "1")
                        .session((MockHttpSession) result.getRequest().getSession()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Robotics Open Lab")))
                .andExpect(content().string(containsString("20.00 BGN")));
    }

    @Test
    void reportsPdfDownloadsForSelectedMonth() throws Exception {
        MvcResult result = mockMvc.perform(post("/login")
                        .param("email", "alex@student.local")
                        .param("password", "password"))
                .andExpect(status().is3xxRedirection())
                .andReturn();

        String eventMonth = YearMonth.from(LocalDate.now().plusDays(5)).toString();

        MvcResult pdf = mockMvc.perform(get("/reports.pdf")
                        .param("month", eventMonth)
                        .param("months", "1")
                        .session((MockHttpSession) result.getRequest().getSession()))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, containsString("report-" + eventMonth + ".pdf")))
                .andReturn();

        assertThat(pdf.getResponse().getContentAsByteArray()).startsWith(new byte[] {'%', 'P', 'D', 'F'});
    }
}
