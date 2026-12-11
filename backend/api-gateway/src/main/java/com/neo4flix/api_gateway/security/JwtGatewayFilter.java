package com.neo4flix.api_gateway.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Set;

@Component
public class JwtGatewayFilter implements GlobalFilter, Ordered {

    private static final Set<String> PUBLIC_PATHS = Set.of(
            "/users/auth/register", "/users/auth/login", "/actuator/health");
    private static final String API_KEY_HEADER = "X-Internal-Api-Key";

    private final SecretKey key;
    private final WebClient userService;
    private final String internalApiKey;

    public JwtGatewayFilter(@Value("${jwt.secret}") String secret,
                            @Value("${internal.user-service-url}") String userServiceUrl,
                            @Value("${internal.api-key}") String internalApiKey,
                            WebClient.Builder webClientBuilder) {
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < 32) throw new IllegalStateException("jwt.secret must be at least 32 bytes");
        this.key = Keys.hmacShaKeyFor(bytes);
        this.userService = webClientBuilder.baseUrl(userServiceUrl).build();
        this.internalApiKey = internalApiKey;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerHttpRequest req = exchange.getRequest();

        // Never trust identity headers coming from outside
        ServerHttpRequest.Builder builder = req.mutate().headers(h -> {
            h.remove("X-User-Id");
            h.remove("X-User-Role");
        });

        String path = req.getPath().value();
        if (req.getMethod() == HttpMethod.OPTIONS || PUBLIC_PATHS.contains(path) || isPublicRead(req.getMethod(), path)) {
            return chain.filter(exchange.mutate().request(builder.build()).build());
        }

        String header = req.getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
        if (header == null || !header.startsWith("Bearer ")) {
            return unauthorized(exchange);
        }

        try {
            Claims c = Jwts.parser().verifyWith(key).build()
                    .parseSignedClaims(header.substring(7)).getPayload();
            if (c.getSubject() == null || c.get("role", String.class) == null) {
                return unauthorized(exchange);
            }
            builder.header("X-User-Id", c.getSubject());
            builder.header("X-User-Role", c.get("role", String.class));
            ServerWebExchange mutated = exchange.mutate().request(builder.build()).build();
            return userExists(c.getSubject())
                    .flatMap(exists -> exists ? chain.filter(mutated) : unauthorized(exchange));
        } catch (JwtException | IllegalArgumentException e) {
            return unauthorized(exchange);
        }
    }

    private static boolean isPublicRead(HttpMethod method, String path) {
        return method == HttpMethod.GET && (path.equals("/movies") || path.startsWith("/movies/"));
    }

    private Mono<Boolean> userExists(String userId) {
        return userService.get()
                .uri("/internal/users/{id}", userId)
                .header(API_KEY_HEADER, internalApiKey)
                .exchangeToMono(response -> Mono.just(response.statusCode().is2xxSuccessful()))
                .onErrorReturn(false);
    }

    private Mono<Void> unauthorized(ServerWebExchange exchange) {
        exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
        return exchange.getResponse().setComplete();
    }

    @Override
    public int getOrder() { return -1; }
}
