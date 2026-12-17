package com.neo4flix.api_gateway.security

import io.jsonwebtoken.Jwts
import io.jsonwebtoken.security.Keys
import org.springframework.cloud.gateway.filter.GatewayFilterChain
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpMethod
import org.springframework.http.HttpStatus
import org.springframework.mock.http.server.reactive.MockServerHttpRequest
import org.springframework.mock.web.server.MockServerWebExchange
import reactor.core.publisher.Mono
import spock.lang.Specification

import java.time.Instant
import java.util.Date

class JwtGatewayFilterSpec extends Specification {

    static final String SECRET = 'test-only-signing-secret-for-auth-tests-0123456789'

    def key = Keys.hmacShaKeyFor(SECRET.getBytes('UTF-8'))
    JwtGatewayFilter filter = new JwtGatewayFilter(SECRET)

    def 'accepts a token signed by user-service'() {
        given:
        def exchange = exchange('/users/me', token(subject: 'user-1', role: 'USER'))
        def chain = Mock(GatewayFilterChain)

        when:
        filter.filter(exchange, chain).block()

        then:
        1 * chain.filter(_) >> Mono.empty()
        exchange.response.statusCode == null
    }

    def 'rejects a token signed with a different key'() {
        given:
        def foreignKey = Keys.hmacShaKeyFor(
                'a-completely-different-signing-secret-0123456789'.getBytes('UTF-8'))
        def exchange = exchange('/users/me', token(key: foreignKey))
        def chain = Mock(GatewayFilterChain)

        when:
        filter.filter(exchange, chain).block()

        then:
        0 * chain.filter(_)
        exchange.response.statusCode == HttpStatus.UNAUTHORIZED
    }

    def 'rejects a two-factor challenge token on protected routes'() {
        given:
        def challenge = Jwts.builder()
                .subject('user-1')
                .claim('purpose', '2fa')
                .issuedAt(Date.from(Instant.now()))
                .expiration(Date.from(Instant.now().plusSeconds(300)))
                .signWith(key).compact()
        def exchange = exchange('/users/me', challenge)
        def chain = Mock(GatewayFilterChain)

        when:
        filter.filter(exchange, chain).block()

        then:
        0 * chain.filter(_)
        exchange.response.statusCode == HttpStatus.UNAUTHORIZED
    }

    def 'allows the 2fa verification endpoint without a token'() {
        given:
        def exchange = MockServerWebExchange.from(
                MockServerHttpRequest.post('/users/auth/2fa/verify').build())
        def chain = Mock(GatewayFilterChain)

        when:
        filter.filter(exchange, chain).block()

        then:
        1 * chain.filter(_) >> Mono.empty()
    }

    def 'rejects a token without a subject or role'() {
        given:
        def exchange = exchange('/users/me', token(subject: null, role: null))
        def chain = Mock(GatewayFilterChain)

        when:
        filter.filter(exchange, chain).block()

        then:
        0 * chain.filter(_)
        exchange.response.statusCode == HttpStatus.UNAUTHORIZED
    }

    def 'rejects a request with no bearer token'() {
        given:
        def exchange = exchange('/users/me', null)
        def chain = Mock(GatewayFilterChain)

        when:
        filter.filter(exchange, chain).block()

        then:
        0 * chain.filter(_)
        exchange.response.statusCode == HttpStatus.UNAUTHORIZED
    }

    def 'allows public login without a token'() {
        given:
        def exchange = MockServerWebExchange.from(
                MockServerHttpRequest.post('/users/auth/login').build())
        def chain = Mock(GatewayFilterChain)

        when:
        filter.filter(exchange, chain).block()

        then:
        1 * chain.filter(_) >> Mono.empty()
    }

    def 'blocks direct access to internal endpoints'() {
        given:
        def exchange = MockServerWebExchange.from(
                MockServerHttpRequest.get('/internal/users/user-1').build())
        def chain = Mock(GatewayFilterChain)

        when:
        filter.filter(exchange, chain).block()

        then:
        0 * chain.filter(_)
        exchange.response.statusCode == HttpStatus.NOT_FOUND
    }

    def 'strips a client supplied internal api key before forwarding'() {
        given:
        def exchange = MockServerWebExchange.from(
                MockServerHttpRequest.get('/movies')
                        .header('X-Internal-Api-Key', 'stolen-key')
                        .build())
        def chain = Mock(GatewayFilterChain)

        when:
        filter.filter(exchange, chain).block()

        then:
        1 * chain.filter({ it.request.headers.getFirst('X-Internal-Api-Key') == null }) >> Mono.empty()
    }

    private MockServerWebExchange exchange(String path, String bearer) {
        def builder = MockServerHttpRequest.method(HttpMethod.GET, URI.create(path))
        if (bearer) {
            builder.header(HttpHeaders.AUTHORIZATION, "Bearer $bearer")
        }
        MockServerWebExchange.from(builder.build())
    }

    private String token(Map opts = [:]) {
        def now = Instant.now()
        def builder = Jwts.builder()
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(300)))
        if (opts.subject) builder.subject(opts.subject)
        if (opts.role) builder.claim('role', opts.role)
        builder.signWith(opts.key ?: key).compact()
    }
}
