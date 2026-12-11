package com.neo4flix.rating_service.DTOs;

import java.math.BigDecimal;

public record UpdateRatingRequest(BigDecimal value) {}
