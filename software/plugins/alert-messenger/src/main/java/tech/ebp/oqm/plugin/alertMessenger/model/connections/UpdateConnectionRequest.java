package tech.ebp.oqm.plugin.alertMessenger.model.connections;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.Set;

public record UpdateConnectionRequest(
    String name,
    String description,

    @Size(min = 1)
	Set<@NotBlank @Email String> destinations,
    Set<@NotBlank @Email String> cc,
    Set<@NotBlank @Email String> bcc
) {}
