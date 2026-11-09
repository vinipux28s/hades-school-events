package com.hades.events.exceptions;

/** Mapped to HTTP 404 by the centralized error handling (task 17). */
public class NotFoundException extends RuntimeException {
    public NotFoundException(String message) {
        super(message);
    }
}
