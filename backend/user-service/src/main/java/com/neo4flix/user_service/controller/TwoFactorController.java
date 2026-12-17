package com.neo4flix.user_service.controller;

import com.neo4flix.user_service.DTOs.DisableTwoFactorRequest;
import com.neo4flix.user_service.DTOs.EnableTwoFactorRequest;
import com.neo4flix.user_service.DTOs.TwoFactorEnableResponse;
import com.neo4flix.user_service.DTOs.TwoFactorSetupResponse;
import com.neo4flix.user_service.service.TwoFactorService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/users/me/2fa")
@RequiredArgsConstructor
public class TwoFactorController {

    private final TwoFactorService twoFactor;

    @PostMapping("/setup")
    public TwoFactorSetupResponse setup(Authentication authentication) {
        return twoFactor.setup((String) authentication.getPrincipal());
    }

    @PostMapping("/enable")
    public TwoFactorEnableResponse enable(Authentication authentication,
                                          @Valid @RequestBody EnableTwoFactorRequest req) {
        return twoFactor.enable((String) authentication.getPrincipal(), req.code());
    }

    @PostMapping("/disable")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void disable(Authentication authentication,
                        @Valid @RequestBody DisableTwoFactorRequest req) {
        twoFactor.disable((String) authentication.getPrincipal(), req.password(), req.code());
    }
}
