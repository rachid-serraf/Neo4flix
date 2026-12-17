package com.neo4flix.user_service.model;

import lombok.Builder;
import lombok.Data;
import org.springframework.data.neo4j.core.schema.GeneratedValue;
import org.springframework.data.neo4j.core.schema.Id;
import org.springframework.data.neo4j.core.schema.Node;
import org.springframework.data.neo4j.core.support.UUIDStringGenerator;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Node("User")
@Data
@Builder
public class User {

    @Id
    @GeneratedValue(UUIDStringGenerator.class)
    private String id;

    private String username;
    private String email;
    private String passwordHash;

    @Builder.Default
    private String role = "USER";

    @Builder.Default
    private boolean enabled = true;

    private boolean twoFactorEnabled;
    private String twoFactorSecret;
    private Long twoFactorLastUsedStep;

    @Builder.Default
    private List<String> twoFactorRecoveryCodes = new ArrayList<>();

    private Instant createdAt;
}