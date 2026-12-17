package com.neo4flix.user_service.service

import com.neo4flix.user_service.model.User
import com.neo4flix.user_service.repository.UserRepository
import com.neo4flix.user_service.security.QrCodeService
import com.neo4flix.user_service.security.SecretCipher
import com.neo4flix.user_service.security.TotpService
import org.springframework.http.HttpStatus
import org.springframework.security.crypto.password.PasswordEncoder
import org.springframework.test.util.ReflectionTestUtils
import org.springframework.web.server.ResponseStatusException
import spock.lang.Specification

class TwoFactorServiceSpec extends Specification {

    static final String KEY = 'test-only-encryption-key-for-two-factor-tests'
    static final String SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'

    UserRepository users = Mock()
    TotpService totp = new TotpService()
    SecretCipher cipher = new SecretCipher(KEY)
    QrCodeService qrCodes = new QrCodeService()
    PasswordEncoder encoder = Mock()
    TwoFactorService service = new TwoFactorService(users, totp, cipher, qrCodes, encoder)

    def setup() {
        ReflectionTestUtils.setField(service, 'issuer', 'Neo4flix')
    }

    def 'setup stores an encrypted secret and returns an enrollment QR code'() {
        given:
        def user = enabledUser()
        user.twoFactorSecret = cipher.encrypt('OLD')

        when:
        def result = service.setup('user-1')

        then:
        1 * users.findById('user-1') >> Optional.of(user)
        1 * users.save(user) >> user
        result.secret().length() >= 32
        result.otpauthUri().startsWith('otpauth://totp/Neo4flix:alice%40example.com')
        result.qrCode().startsWith('data:image/png;base64,')
        user.twoFactorSecret.startsWith('enc:v1:')
        user.twoFactorSecret != result.secret()
        user.twoFactorLastUsedStep == null
    }

    def 'setup rejects an account that already has two-factor enabled'() {
        given:
        def user = enabledUser()
        user.twoFactorEnabled = true

        when:
        service.setup('user-1')

        then:
        1 * users.findById('user-1') >> Optional.of(user)
        0 * users.save(_)
        def e = thrown(ResponseStatusException)
        e.statusCode == HttpStatus.CONFLICT
    }

    def 'enable verifies a code, turns 2FA on and issues hashed one-time recovery codes'() {
        given:
        def user = enabledUser()
        user.twoFactorSecret = cipher.encrypt(SECRET)
        def code = totp.code(SECRET, totp.currentStep(java.time.Instant.now()))

        when:
        def result = service.enable('user-1', code)

        then:
        1 * users.findById('user-1') >> Optional.of(user)
        result.recoveryCodes().size() == 8
        user.twoFactorEnabled
        user.twoFactorRecoveryCodes.size() == 8
        !user.twoFactorRecoveryCodes.contains(result.recoveryCodes().first())
        8 * encoder.encode(_) >> { String value -> "hash:$value" }
        1 * users.save(user) >> user
    }

    def 'enable rejects a wrong code and requires setup first'() {
        given:
        def user = enabledUser()
        user.twoFactorSecret = cipher.encrypt(SECRET)

        when:
        service.enable('user-1', '000000')

        then:
        users.findById('user-1') >> Optional.of(user)
        def wrong = thrown(ResponseStatusException)
        wrong.statusCode == HttpStatus.BAD_REQUEST
        !user.twoFactorEnabled

        when:
        user.twoFactorSecret = null
        service.enable('user-1', '123456')

        then:
        users.findById('user-1') >> Optional.of(user)
        thrown(ResponseStatusException)
    }

    def 'login verification consumes a recovery code once'() {
        given:
        def user = enabledUser()
        user.twoFactorEnabled = true
        user.twoFactorSecret = cipher.encrypt(SECRET)
        user.twoFactorRecoveryCodes = ['hash:ABCDEFGHIJ', 'hash:KLMNPQRSTV']

        when:
        service.verifyLogin('user-1', 'abcd-efghij')

        then:
        1 * users.findById('user-1') >> Optional.of(user)
        encoder.matches('ABCDEFGHIJ', 'hash:ABCDEFGHIJ') >> true
        1 * users.save(user) >> user
        user.twoFactorRecoveryCodes == ['hash:KLMNPQRSTV']
    }

    def 'login verification rejects a code that was already used'() {
        given:
        def user = enabledUser()
        user.twoFactorEnabled = true
        user.twoFactorSecret = cipher.encrypt(SECRET)
        long step = totp.currentStep(java.time.Instant.now())
        user.twoFactorLastUsedStep = step
        def code = totp.code(SECRET, step)

        when:
        service.verifyLogin('user-1', code)

        then:
        users.findById('user-1') >> Optional.of(user)
        def e = thrown(ResponseStatusException)
        e.statusCode == HttpStatus.UNAUTHORIZED
    }

    def 'disable requires both the password and a valid second factor'() {
        given:
        def user = enabledUser()
        user.twoFactorEnabled = true
        user.twoFactorSecret = cipher.encrypt(SECRET)
        user.twoFactorRecoveryCodes = ['hash:ABCDEFGHIJ']
        def code = totp.code(SECRET, totp.currentStep(java.time.Instant.now()))

        when:
        service.disable('user-1', 'wrong', code)

        then:
        users.findById('user-1') >> Optional.of(user)
        encoder.matches('wrong', 'hashed') >> false
        def badPassword = thrown(ResponseStatusException)
        badPassword.statusCode == HttpStatus.BAD_REQUEST
        user.twoFactorEnabled

        when:
        service.disable('user-1', 'Sup3r$ecretPass', code)

        then:
        users.findById('user-1') >> Optional.of(user)
        encoder.matches('Sup3r$ecretPass', 'hashed') >> true
        1 * users.save(user) >> user
        !user.twoFactorEnabled
        user.twoFactorSecret == null
        user.twoFactorLastUsedStep == null
        user.twoFactorRecoveryCodes.isEmpty()
    }

    private static User enabledUser() {
        User.builder().id('user-1').username('alice').email('alice@example.com')
                .passwordHash('hashed').enabled(true).role('USER').build()
    }
}
