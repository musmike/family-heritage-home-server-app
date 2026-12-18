package com.musmike.familyheritage.person.repository;

import com.musmike.familyheritage.person.model.FamilyChildGedcomData;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FamilyChildGedcomDataRepository extends JpaRepository<FamilyChildGedcomData, Long> {
}