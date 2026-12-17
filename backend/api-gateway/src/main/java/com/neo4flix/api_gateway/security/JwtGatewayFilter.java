package com.neo4flix.api_gateway.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.JwtParser;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.server.PathContainer;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.util.pattern.PathPattern;
import org.springframework.web.util.pattern.PathPatternParser;

import reactor.core.publisher.Mono;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

@Component
public class JwtGatewayFilter implements GlobalFilter, Ordered {

    private static final PathPatternParser PARSER = new PathPatternParser();
    private static final Map<HttpMethod, List<PathPattern>> PUBLIC_ROUTES = Map.of(
            HttpMethod.OPTIONS, patterns("/**"),
            HttpMethod.GET,     patterns("/actuator/health", "/movies/**"),
            HttpMethod.POST,    patterns("/users/auth/register", "/users/auth/login", "/users/auth/2fa/verify"));

    private final JwtParser parser;

    public JwtGatewayFilter(@Value("${jwt.secret}") String secret) {
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < 32) throw new IllegalStateException("jwt.secret must be at least 32 bytes");
        this.parser = Jwts.parser()
                .verifyWith(Keys.hmacShaKeyFor(bytes))
                .clockSkewSeconds(30)
                .build();
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerHttpRequest req = exchange.getRequest();

        String path = req.getURI().getPath();
        if (path.contains("..") || path.startsWith("/internal")) {
            return respond(exchange, HttpStatus.NOT_FOUND);
        }

        // Clients must never be able to send the internal key
        ServerWebExchange clean = exchange.mutate()
                .request(req.mutate().headers(h -> h.remove("X-Internal-Api-Key")).build())
                .build();

        if (isPublic(req) || hasValidAccessToken(req)) {
            return chain.filter(clean);
        }
        return respond(exchange, HttpStatus.UNAUTHORIZED);
    }

    private static boolean isPublic(ServerHttpRequest req) {
        PathContainer path = req.getPath().pathWithinApplication();
        return PUBLIC_ROUTES.getOrDefault(req.getMethod(), List.of()).stream()
                .anyMatch(p -> p.matches(path));
    }

    private boolean hasValidAccessToken(ServerHttpRequest req) {
        String header = req.getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
        if (header == null || !header.startsWith("Bearer ")) return false;
        try {
            Claims c = parser.parseSignedClaims(header.substring(7)).getPayload();
            boolean challenge = "2fa".equals(c.get("purpose", String.class));
            return !challenge && c.getSubject() != null && c.get("role", String.class) != null;
        } catch (JwtException | IllegalArgumentException e) {
            return false;
        }
    }

    private static Mono<Void> respond(ServerWebExchange exchange, HttpStatusCode status) {
        exchange.getResponse().setStatusCode(status);
        return exchange.getResponse().setComplete();
    }

    private static List<PathPattern> patterns(String... p) {
        return Arrays.stream(p).map(PARSER::parse).toList();
    }

    @Override
    public int getOrder() { return -1; }
}