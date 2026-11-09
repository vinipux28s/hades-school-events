package com.hades.events.exceptions;

/** Mapped to HTTP 400 (bad request) with a clear message (task 17). */
public class BadRequestException extends RuntimeException {
    public BadRequestException(String message) {
        super(message);
    }
}
