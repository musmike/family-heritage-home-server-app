package com.musmike.familyheritage.integration.common;

import com.musmike.familyheritage.integration.AbstractIntegrationTest;
import com.musmike.familyheritage.common.model.UserCode;
import com.musmike.familyheritage.common.repository.UserCodeRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

public class UserCodeRepositoryTest extends AbstractIntegrationTest {
    @Autowired
    private UserCodeRepository userCodeRepository;

    @Test
    @Transactional
    void shouldSaveAndRetrieveUserCode() {
        // GIVEN
        UserCode code = new UserCode();
        code.setCategory("EVENT_TYPE");
        code.setCode("CUSTOM_TRIP_TEST");
        code.setIsSystem(true);

        // WHEN
        userCodeRepository.save(code);

        // THEN
        Optional<UserCode> found = userCodeRepository.findByCategoryAndCode("EVENT_TYPE", "CUSTOM_TRIP_TEST");
        assertThat(found).isPresent();
        assertThat(found.get().getCode()).isEqualTo("CUSTOM_TRIP_TEST");
        assertThat(found.get().getIsSystem()).isTrue();
    }

    @Test
    @Transactional
    void shouldThrowExceptionWhenSavingDuplicateCategoryAndCode() {
        // GIVEN
        UserCode code1 = new UserCode();
        code1.setCategory("TEST_CAT");
        code1.setCode("DUPLICATE");
        userCodeRepository.save(code1);

        UserCode code2 = new UserCode();
        code2.setCategory("TEST_CAT");
        code2.setCode("DUPLICATE");

        // WHEN & THEN
        assertThrows(DataIntegrityViolationException.class, () -> {
            userCodeRepository.save(code2);
            userCodeRepository.flush();
        });
    }
}