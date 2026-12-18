package com.musmike.familyheritage.common.repository;

import com.musmike.familyheritage.common.model.UserCode;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface UserCodeRepository extends JpaRepository<UserCode, Long> {
    Optional<UserCode> findByCategoryAndCode(String category, String code);
    List<UserCode> findByCategoryOrderByCodeAsc(String category);
}