package com.neo4flix.user_service.DTOs;

import java.util.List;

public record TwoFactorEnableResponse(List<String> recoveryCodes) {}
