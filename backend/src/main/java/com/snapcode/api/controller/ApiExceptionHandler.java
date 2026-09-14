package com.snapcode.api.controller;

import com.snapcode.api.model.ApiError;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.client.RestClientResponseException;

import java.time.Instant;

@RestControllerAdvice
public class ApiExceptionHandler {
    @ExceptionHandler(IllegalArgumentException.class)
    ResponseEntity<ApiError> badRequest(IllegalArgumentException ex) {
        return ResponseEntity.badRequest().body(
                new ApiError(Instant.now(), 400, ex.getMessage())
        );
    }

    @ExceptionHandler(RestClientResponseException.class)
    ResponseEntity<ApiError> upstream(RestClientResponseException ex) {
        String message = "Gemini API request failed (HTTP " + ex.getStatusCode().value() + ")";
        return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(
                new ApiError(Instant.now(), 502, message)
        );
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ApiError> unexpected(Exception ex) {
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(
                new ApiError(Instant.now(), 500, ex.getMessage() == null ? "Unexpected server error" : ex.getMessage())
        );
    }
}
