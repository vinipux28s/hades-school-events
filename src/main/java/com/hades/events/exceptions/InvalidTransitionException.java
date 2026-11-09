package com.hades.events.exceptions;

/** Blocked workflow transition; mapped to HTTP 400 with a clear message (task 09). */
public class InvalidTransitionException extends RuntimeException {
    public InvalidTransitionException(String message) {
        super(message);
    }
}
