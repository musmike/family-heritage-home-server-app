package com.musmike.familyheritage.event.repository;

import com.musmike.familyheritage.event.model.AttributeDefinition;
import com.musmike.familyheritage.common.model.UserCode;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface AttributeDefinitionRepository extends JpaRepository<AttributeDefinition, Long> {
    Optional<AttributeDefinition> findByUserCodeAndCode(UserCode userCode, String code);
}
