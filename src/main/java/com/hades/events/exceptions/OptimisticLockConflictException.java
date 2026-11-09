package com.hades.events.exceptions;

/** Mapped to HTTP 409 by the centralized error handling (task 18). */
public class OptimisticLockConflictException extends RuntimeException {
    public OptimisticLockConflictException(String message) {
        super(message);
    }
}
