package com.neo4flix.user_service.service;

import com.neo4flix.user_service.DTOs.TwoFactorEnableResponse;
import com.neo4flix.user_service.DTOs.TwoFactorSetupResponse;
import com.neo4flix.user_service.model.User;
import com.neo4flix.user_service.repository.UserRepository;
import com.neo4flix.user_service.security.QrCodeService;
import com.neo4flix.user_service.security.SecretCipher;
import com.neo4flix.user_service.security.TotpService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class TwoFactorService {

    private static final int RECOVERY_CODE_COUNT = 8;
    private static final int RECOVERY_CODE_LENGTH = 10;
    private static final String RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository users;
    private final TotpService totp;
    private final SecretCipher cipher;
    private final QrCodeService qrCodes;
    private final PasswordEncoder encoder;

    @Value("${two-factor.issuer:Neo4flix}")
    private String issuer;

    public TwoFactorSetupResponse setup(String userId) {
        User user = find(userId);
        if (user.isTwoFactorEnabled()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Two-factor authentication is already enabled");
        }
        String secret = totp.generateSecret();
        user.setTwoFactorSecret(cipher.encrypt(secret));
        user.setTwoFactorLastUsedStep(null);
        users.save(user);

        String uri = totp.otpauthUri(issuer, user.getEmail(), secret);
        return new TwoFactorSetupResponse(secret, uri, qrCodes.dataUri(uri));
    }

    public TwoFactorEnableResponse enable(String userId, String code) {
        User user = find(userId);
        if (user.isTwoFactorEnabled()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Two-factor authentication is already enabled");
        }
        if (user.getTwoFactorSecret() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Start two-factor setup before enabling it");
        }
        String secret = cipher.decrypt(user.getTwoFactorSecret());
        Long step = totp.verify(secret, normalizeCode(code), user.getTwoFactorLastUsedStep())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid verification code"));

        List<String> plainCodes = generateRecoveryCodes();
        List<String> hashes = new ArrayList<>();
        for (String plain : plainCodes) hashes.add(encoder.encode(normalizeRecoveryCode(plain)));

        user.setTwoFactorEnabled(true);
        user.setTwoFactorLastUsedStep(step);
        user.setTwoFactorRecoveryCodes(hashes);
        users.save(user);
        return new TwoFactorEnableResponse(plainCodes);
    }

    public User verifyLogin(String userId, String code) {
        User user = find(userId);
        if (!user.isTwoFactorEnabled() || user.getTwoFactorSecret() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Two-factor authentication is not enabled");
        }
        if (!consumeCode(user, code)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid verification code");
        }
        return users.save(user);
    }

    public void disable(String userId, String password, String code) {
        User user = find(userId);
        if (!user.isTwoFactorEnabled()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Two-factor authentication is not enabled");
        }
        if (user.getPasswordHash() == null || !encoder.matches(password, user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Incorrect password or verification code");
        }
        if (!consumeCode(user, code)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Incorrect password or verification code");
        }
        user.setTwoFactorEnabled(false);
        user.setTwoFactorSecret(null);
        user.setTwoFactorLastUsedStep(null);
        user.setTwoFactorRecoveryCodes(new ArrayList<>());
        users.save(user);
    }

    private boolean consumeCode(User user, String rawCode) {
        String code = normalizeCode(rawCode);
        String secret = cipher.decrypt(user.getTwoFactorSecret());
        Optional<Long> step = totp.verify(secret, code, user.getTwoFactorLastUsedStep());
        if (step.isPresent()) {
            user.setTwoFactorLastUsedStep(step.get());
            return true;
        }
        return consumeRecoveryCode(user, normalizeRecoveryCode(rawCode));
    }

    private boolean consumeRecoveryCode(User user, String normalized) {
        if (normalized == null || normalized.length() != RECOVERY_CODE_LENGTH) return false;
        List<String> hashes = user.getTwoFactorRecoveryCodes();
        if (hashes == null) return false;
        for (int i = 0; i < hashes.size(); i++) {
            if (encoder.matches(normalized, hashes.get(i))) {
                List<String> remaining = new ArrayList<>(hashes);
                remaining.remove(i);
                user.setTwoFactorRecoveryCodes(remaining);
                return true;
            }
        }
        return false;
    }

    private static List<String> generateRecoveryCodes() {
        List<String> codes = new ArrayList<>();
        for (int i = 0; i < RECOVERY_CODE_COUNT; i++) {
            StringBuilder raw = new StringBuilder(RECOVERY_CODE_LENGTH);
            for (int j = 0; j < RECOVERY_CODE_LENGTH; j++) {
                raw.append(RECOVERY_ALPHABET.charAt(RANDOM.nextInt(RECOVERY_ALPHABET.length())));
            }
            codes.add(raw.substring(0, 5) + "-" + raw.substring(5));
        }
        return codes;
    }

    private static String normalizeCode(String code) {
        if (code == null) return null;
        String trimmed = code.trim().replace(" ", "");
        return trimmed;
    }

    private static String normalizeRecoveryCode(String code) {
        if (code == null) return null;
        String normalized = code.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", "");
        return normalized;
    }

    private User find(String userId) {
        return users.findById(userId)
                .filter(User::isEnabled)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
    }
}
