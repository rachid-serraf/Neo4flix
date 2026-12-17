package com.neo4flix.user_service.security;

import com.neo4flix.user_service.model.User;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;

@Service
public class JwtService {

    public static final String PURPOSE_TWO_FACTOR = "2fa";
    private static final long TWO_FACTOR_MINUTES = 5;

    private final SecretKey key;
    private final long expirationMinutes;

    public JwtService(@Value("${jwt.secret}") String secret,
                      @Value("${jwt.expiration-minutes}") long expirationMinutes) {
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < 32) {
            throw new IllegalStateException("jwt.secret must be at least 32 bytes");
        }
        this.key = Keys.hmacShaKeyFor(bytes);
        this.expirationMinutes = expirationMinutes;
    }

    public String generate(User u) {
        Instant now = Instant.now();
        return Jwts.builder()
                .subject(u.getId())
                .claim("purpose", "access")
                .claim("role", u.getRole())
                .claim("username", u.getUsername())
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(expirationMinutes, ChronoUnit.MINUTES)))
                .signWith(key)
                .compact();
    }

    /** Short-lived token proving the password step passed; it cannot access any resource. */
    public String generateTwoFactorChallenge(User u) {
        Instant now = Instant.now();
        return Jwts.builder()
                .subject(u.getId())
                .claim("purpose", PURPOSE_TWO_FACTOR)
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(TWO_FACTOR_MINUTES, ChronoUnit.MINUTES)))
                .signWith(key)
                .compact();
    }

    public String parseTwoFactorChallenge(String token) {
        Claims c = parse(token);
        if (!PURPOSE_TWO_FACTOR.equals(c.get("purpose", String.class)) || c.getSubject() == null) {
            throw new IllegalArgumentException("Not a two-factor challenge token");
        }
        return c.getSubject();
    }

    public Claims parse(String token) {
        return Jwts.parser().verifyWith(key).build()
                .parseSignedClaims(token).getPayload();
    }

    public long expiresInSeconds() { return expirationMinutes * 60; }
}