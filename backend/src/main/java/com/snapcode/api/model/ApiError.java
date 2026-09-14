package com.snapcode.api.model;

import java.time.Instant;

public record ApiError(
        Instant timestamp,
        int status,
        String error
) {}
