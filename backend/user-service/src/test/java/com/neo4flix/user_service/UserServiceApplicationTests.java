package com.neo4flix.user_service;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;

import static org.junit.jupiter.api.Assertions.assertEquals;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "jwt.secret=test-only-signing-secret-for-auth-tests", "jwt.expiration-minutes=5", "internal.api-key=test-only"
})
class UserServiceApplicationTests {

    @LocalServerPort int port;

    @Test
    void returnsValidationErrorsToGuestsWhileKeepingProfilesPrivate() {
        var client = RestClient.create("http://localhost:" + port);
        var invalidRegistration = client.post().uri("/users/auth/register")
                .contentType(MediaType.APPLICATION_JSON).body("{}")
                .exchange((request, response) -> response.getStatusCode());
        assertEquals(HttpStatus.BAD_REQUEST, invalidRegistration);

        var guestProfile = client.get().uri("/users/me").exchange((request, response) -> response.getStatusCode());
        assertEquals(HttpStatus.UNAUTHORIZED, guestProfile);
    }
}
