package com.hades.events.exceptions;

/** Mapped to HTTP 403 by the centralized error handling (task 01 + 17). */
public class AccessDeniedAppException extends RuntimeException {
    public AccessDeniedAppException(String message) {
        super(message);
    }
}
