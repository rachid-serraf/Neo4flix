package com.neo4flix.user_service.security

import spock.lang.Specification

import java.time.Instant

class TotpServiceSpec extends Specification {

    TotpService totp = new TotpService()

    def 'matches the RFC 6238 SHA-1 test vector'() {
        given:
        def secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'

        expect:
        totp.code(secret, totp.currentStep(Instant.ofEpochSecond(59))) == '287082'
    }

    def 'accepts codes from the current, previous and next 30 second steps'() {
        given:
        def secret = totp.generateSecret()
        long step = totp.currentStep(Instant.now())

        expect:
        totp.verify(secret, totp.code(secret, step), null) == Optional.of(step)
        totp.verify(secret, totp.code(secret, step - 1), null) == Optional.of(step - 1)
        totp.verify(secret, totp.code(secret, step + 1), null) == Optional.of(step + 1)
    }

    def 'rejects an already used step, codes outside the window and malformed input'() {
        given:
        def secret = totp.generateSecret()
        long step = totp.currentStep(Instant.now())

        expect:
        totp.verify(secret, totp.code(secret, step), step) == Optional.empty()
        totp.verify(secret, totp.code(secret, step - 3), null) == Optional.empty()
        totp.verify(secret, '12345', null) == Optional.empty()
        totp.verify(secret, 'abcdef', null) == Optional.empty()
        totp.verify(null, '123456', null) == Optional.empty()
    }

    def 'builds an authenticator compatible otpauth URI'() {
        when:
        def uri = totp.otpauthUri('Neo4flix', 'alice@example.com', 'ABCDEF')

        then:
        uri.startsWith('otpauth://totp/Neo4flix:alice%40example.com?secret=ABCDEF&issuer=Neo4flix')
        uri.contains('algorithm=SHA1&digits=6&period=30')
    }
}
