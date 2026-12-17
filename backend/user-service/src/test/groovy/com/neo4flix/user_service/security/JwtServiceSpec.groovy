package com.neo4flix.user_service.security

import com.neo4flix.user_service.model.User
import spock.lang.Specification

class JwtServiceSpec extends Specification {

    static final String SECRET = 'test-only-signing-secret-for-auth-tests-0123456789'

    JwtService jwt = new JwtService(SECRET, 5)

    def 'generated token carries the user identity and is verifiable with the shared key'() {
        given:
        def user = User.builder()
                .id('user-1')
                .username('alice')
                .role('ADMIN')
                .build()

        when:
        def claims = jwt.parse(jwt.generate(user))

        then:
        claims.subject == 'user-1'
        claims['role'] == 'ADMIN'
        claims['username'] == 'alice'
    }

    def 'a token signed with a different key is rejected'() {
        given:
        def attacker = new JwtService('a-completely-different-signing-secret-0123456789', 5)
        def user = User.builder().id('user-1').username('alice').role('ADMIN').build()

        when:
        jwt.parse(attacker.generate(user))

        then:
        thrown(io.jsonwebtoken.JwtException)
    }

    def 'token expiration is derived from the configured lifetime'() {
        given:
        def user = User.builder().id('user-1').username('alice').role('USER').build()

        when:
        def claims = jwt.parse(jwt.generate(user))

        then:
        jwt.expiresInSeconds() == 300
        claims.expiration.time - claims.issuedAt.time == 300_000
    }

    def 'challenge tokens only prove the password step and cannot be used as access tokens'() {
        given:
        def user = User.builder().id('user-1').username('alice').role('ADMIN').build()

        when:
        def challenge = jwt.generateTwoFactorChallenge(user)
        def claims = jwt.parse(challenge)

        then:
        claims['purpose'] == '2fa'
        claims['role'] == null
        claims.expiration.time - claims.issuedAt.time == 300_000
        jwt.parseTwoFactorChallenge(challenge) == 'user-1'
    }

    def 'an access token is not accepted as a two-factor challenge'() {
        given:
        def user = User.builder().id('user-1').username('alice').role('USER').build()

        when:
        jwt.parseTwoFactorChallenge(jwt.generate(user))

        then:
        thrown(IllegalArgumentException)
    }

    def 'rejects secrets shorter than 32 bytes'() {
        when:
        new JwtService('too-short', 5)

        then:
        thrown(IllegalStateException)
    }
}
