package com.hades.events.config;

import com.hades.events.exceptions.AccessDeniedAppException;
import com.hades.events.exceptions.BadRequestException;
import com.hades.events.exceptions.InvalidTransitionException;
import com.hades.events.exceptions.NotFoundException;
import com.hades.events.exceptions.OptimisticLockConflictException;
import com.hades.events.exceptions.UnauthorizedException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/**
 * Centralized error handling (task 17):
 * - REST endpoints receive ProblemDetail with predictable statuses;
 * - MVC flows redirect with a flash error or render the 403/error pages;
 * - stack traces never reach clients.
 *
 * A plain {@code @ControllerAdvice} (not {@code @RestControllerAdvice}) is used so
 * MVC view names are still resolved for browser requests; REST methods return a
 * {@link ResponseEntity} with a {@link ProblemDetail} body explicitly.
 */
@ControllerAdvice
public class GlobalErrorAdvice {

    @ExceptionHandler(NotFoundException.class)
    public Object notFound(NotFoundException exception, HttpServletRequest request,
                           RedirectAttributes redirect) {
        if (rest(request)) {
            return problem(HttpStatus.NOT_FOUND, exception.getMessage());
        }
        redirect.addFlashAttribute("error", exception.getMessage());
        return "redirect:/";
    }

    @ExceptionHandler({BadRequestException.class, InvalidTransitionException.class})
    public Object badRequest(RuntimeException exception, HttpServletRequest request,
                             RedirectAttributes redirect) {
        if (rest(request)) {
            return problem(HttpStatus.BAD_REQUEST, exception.getMessage());
        }
        redirect.addFlashAttribute("error", exception.getMessage());
        return "redirect:/";
    }

    @ExceptionHandler(AccessDeniedAppException.class)
    public Object accessDenied(AccessDeniedAppException exception, HttpServletRequest request,
                               HttpServletResponse response) {
        if (rest(request)) {
            return problem(HttpStatus.FORBIDDEN, exception.getMessage());
        }
        response.setStatus(HttpStatus.FORBIDDEN.value());
        return "403";
    }

    @ExceptionHandler(UnauthorizedException.class)
    public Object unauthorized(UnauthorizedException exception, HttpServletRequest request,
                               HttpServletResponse response) {
        if (rest(request)) {
            return problem(HttpStatus.UNAUTHORIZED, exception.getMessage());
        }
        response.setStatus(HttpStatus.UNAUTHORIZED.value());
        return "redirect:/login";
    }

    @ExceptionHandler(OptimisticLockConflictException.class)
    public Object conflict(OptimisticLockConflictException exception, HttpServletRequest request,
                           RedirectAttributes redirect) {
        if (rest(request)) {
            return problem(HttpStatus.CONFLICT, exception.getMessage());
        }
        redirect.addFlashAttribute("error", exception.getMessage());
        return "redirect:/";
    }

    @ExceptionHandler({org.springframework.web.bind.MethodArgumentNotValidException.class,
            org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class,
            org.springframework.http.converter.HttpMessageNotReadableException.class})
    public Object invalidRequest(Exception exception, HttpServletRequest request) {
        if (rest(request)) {
            return problem(HttpStatus.BAD_REQUEST, "The request is invalid.");
        }
        return "redirect:/";
    }

    @ExceptionHandler(Exception.class)
    public Object generic(Exception exception, HttpServletRequest request,
                          RedirectAttributes redirect) {
        boolean invalidInput = exception instanceof IllegalArgumentException;
        String detail = invalidInput ? exception.getMessage() : "Unexpected server error.";
        if (rest(request)) {
            return problem(invalidInput ? HttpStatus.BAD_REQUEST : HttpStatus.INTERNAL_SERVER_ERROR, detail);
        }
        redirect.addFlashAttribute("error", detail);
        return "redirect:/";
    }

    @ExceptionHandler(NoResourceFoundException.class)
    @ResponseStatus(HttpStatus.NOT_FOUND)
    public void noResource() {
        // handled by the MVC error view; no stack trace is exposed
    }

    private ResponseEntity<ProblemDetail> problem(HttpStatus status, String detail) {
        return ResponseEntity.status(status).body(ProblemDetail.forStatusAndDetail(status, detail));
    }

    private boolean rest(HttpServletRequest request) {
        return request.getRequestURI().startsWith("/api");
    }
}
