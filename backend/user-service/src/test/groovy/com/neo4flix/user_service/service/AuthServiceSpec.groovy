package com.neo4flix.user_service.service

import com.neo4flix.user_service.DTOs.LoginRequest
import com.neo4flix.user_service.DTOs.RegisterRequest
import com.neo4flix.user_service.model.User
import com.neo4flix.user_service.repository.UserRepository
import org.springframework.http.HttpStatus
import org.springframework.security.crypto.password.PasswordEncoder
import org.springframework.web.server.ResponseStatusException
import spock.lang.Specification

class AuthServiceSpec extends Specification {

    UserRepository users = Mock()
    PasswordEncoder encoder = Mock()
    AuthService auth = new AuthService(users, encoder)

    def 'registration normalizes the email and stores a hash, never the raw password'() {
        given:
        def request = new RegisterRequest('alice', '  Alice@Example.COM ', 'Sup3r$ecretPass')

        when:
        def saved = auth.register(request)

        then:
        1 * users.existsByEmail('alice@example.com') >> false
        1 * users.existsByUsername('alice') >> false
        1 * encoder.encode('Sup3r$ecretPass') >> 'hashed'
        1 * users.save(_) >> { User u -> u }

        saved.email == 'alice@example.com'
        saved.passwordHash == 'hashed'
        saved.role == 'USER'
        saved.enabled
    }

    def 'registration rejects a duplicate email'() {
        given:
        def request = new RegisterRequest('alice', 'alice@example.com', 'Sup3r$ecretPass')

        when:
        auth.register(request)

        then:
        users.existsByEmail('alice@example.com') >> true
        0 * encoder.encode(_)
        0 * users.save(_)

        and:
        def e = thrown(ResponseStatusException)
        e.statusCode == HttpStatus.CONFLICT
    }

    def 'registration rejects a duplicate username'() {
        given:
        def request = new RegisterRequest('alice', 'alice@example.com', 'Sup3r$ecretPass')

        when:
        auth.register(request)

        then:
        users.existsByEmail('alice@example.com') >> false
        users.existsByUsername('alice') >> true
        0 * users.save(_)

        and:
        def e = thrown(ResponseStatusException)
        e.statusCode == HttpStatus.CONFLICT
    }

    def 'login accepts a matching password for an enabled account'() {
        given:
        def request = new LoginRequest(' Alice@Example.com ', 'Sup3r$ecretPass')
        def user = User.builder()
                .id('user-1').email('alice@example.com').passwordHash('hashed')
                .enabled(true).role('USER').build()

        when:
        def result = auth.authenticate(request)

        then:
        1 * users.findByEmail('alice@example.com') >> Optional.of(user)
        1 * encoder.matches('Sup3r$ecretPass', 'hashed') >> true
        result.is(user)
    }

    def 'login fails with 401 for an unknown email'() {
        when:
        auth.authenticate(new LoginRequest('alice@example.com', 'Sup3r$ecretPass'))

        then:
        users.findByEmail('alice@example.com') >> Optional.empty()
        0 * encoder.matches(_, _)

        and:
        def e = thrown(ResponseStatusException)
        e.statusCode == HttpStatus.UNAUTHORIZED
    }

    def 'login fails with 401 for a wrong password'() {
        given:
        def user = enabledUser('hashed')

        when:
        auth.authenticate(new LoginRequest('alice@example.com', 'wrong'))

        then:
        users.findByEmail('alice@example.com') >> Optional.of(user)
        encoder.matches('wrong', 'hashed') >> false

        and:
        def e = thrown(ResponseStatusException)
        e.statusCode == HttpStatus.UNAUTHORIZED
    }

    def 'login fails with 401 for a disabled account without checking the password'() {
        given:
        def user = enabledUser('hashed')
        user.enabled = false

        when:
        auth.authenticate(new LoginRequest('alice@example.com', 'Sup3r$ecretPass'))

        then:
        users.findByEmail('alice@example.com') >> Optional.of(user)
        0 * encoder.matches(_, _)

        and:
        def e = thrown(ResponseStatusException)
        e.statusCode == HttpStatus.UNAUTHORIZED
    }

    def 'login fails with 401 when the stored hash is missing'() {
        given:
        def user = enabledUser(null)

        when:
        auth.authenticate(new LoginRequest('alice@example.com', 'Sup3r$ecretPass'))

        then:
        users.findByEmail('alice@example.com') >> Optional.of(user)
        0 * encoder.matches(_, _)

        and:
        def e = thrown(ResponseStatusException)
        e.statusCode == HttpStatus.UNAUTHORIZED
    }

    private static User enabledUser(String hash) {
        User.builder().id('user-1').email('alice@example.com').passwordHash(hash)
                .enabled(true).role('USER').build()
    }
}
