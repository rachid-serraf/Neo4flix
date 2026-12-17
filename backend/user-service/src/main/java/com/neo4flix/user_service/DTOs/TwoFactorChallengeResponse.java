package com.neo4flix.user_service.DTOs;

public record TwoFactorChallengeResponse(boolean twoFactorRequired, String challengeToken) {}
