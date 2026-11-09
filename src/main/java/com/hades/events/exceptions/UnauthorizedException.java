package com.hades.events.exceptions;

/** Missing authentication for a REST call; mapped to HTTP 401 (task 16 + 17). */
public class UnauthorizedException extends RuntimeException {
    public UnauthorizedException(String message) {
        super(message);
    }
}
