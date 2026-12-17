package com.neo4flix.user_service.security

import spock.lang.Specification

class SecretCipherSpec extends Specification {

    static final String KEY = 'test-only-encryption-key-for-two-factor-tests'

    def 'round-trips secrets without storing the plaintext'() {
        given:
        def cipher = new SecretCipher(KEY)

        when:
        def encrypted = cipher.encrypt('JBSWY3DPEHPK3PXP')

        then:
        encrypted.startsWith('enc:v1:')
        !encrypted.contains('JBSWY3DPEHPK3PXP')
        cipher.decrypt(encrypted) == 'JBSWY3DPEHPK3PXP'
    }

    def 'uses a fresh nonce for every encryption'() {
        given:
        def cipher = new SecretCipher(KEY)

        expect:
        cipher.encrypt('same-secret') != cipher.encrypt('same-secret')
    }

    def 'rejects secrets shorter than 32 bytes'() {
        when:
        new SecretCipher('too-short')

        then:
        thrown(IllegalStateException)
    }
}
